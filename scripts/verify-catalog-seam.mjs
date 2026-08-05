#!/usr/bin/env node
// Autonomy-family-mode epic, PRP 01 — catalog-seam equivalence check.
//
// This PRP's entire acceptance criterion is "nothing changed": the catalog
// data layer moved from a compile-time singleton (top-level exported
// functions closed over one static import) to a buildCatalog(mode) factory,
// and 19 call sites across the app were migrated to read through it. A
// typecheck proves the refactor compiles; it says nothing about whether the
// behaviour is identical. This script does — it loads BOTH the pre-refactor
// accessors (via `git show <ref>:…`, written to a sibling temp file so its
// relative `./catalog.json` import still resolves) and buildCatalog('business')
// from the current working tree, then deep-compares every accessor's output
// across every locale and every documented filter combination.
//
// Requires Node's TypeScript syntax stripping (--experimental-strip-types,
// unflagged in Node >=22.7, stable behind the flag in 22.6). Verified against
// the Node version this repo actually runs (22.22.0). A JSON-import loader
// (json-import-hook.mjs, sibling file) is registered programmatically so the
// catalog/copy .json imports resolve without Node's import-attribute
// requirement, which Next.js's own bundler doesn't enforce — this script
// exists to check app behaviour, not to impose a stricter module contract
// than the app itself has.

import { register } from 'node:module'
import { pathToFileURL } from 'node:url'
import { execSync } from 'node:child_process'
import { writeFileSync, unlinkSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const DATA_DIR = join(ROOT, 'src/features/autonomy/data')

register(pathToFileURL(join(__dirname, 'json-import-hook.mjs')).href, pathToFileURL(ROOT + '/'))

const BASE_REF = process.env.VERIFY_BASE_REF || 'HEAD'
const OLD_FILE = join(DATA_DIR, '_pre-seam-index.generated.ts')

function loadOldModule() {
  const source = execSync(`git show ${BASE_REF}:src/features/autonomy/data/index.ts`, {
    cwd: ROOT,
    encoding: 'utf8',
  })
  if (!source.includes('export function getDepartments')) {
    throw new Error(
      `git show ${BASE_REF}:src/features/autonomy/data/index.ts does not look like the pre-seam singleton ` +
      `(no top-level "export function getDepartments") — pass VERIFY_BASE_REF=<a commit before the seam landed>.`,
    )
  }
  writeFileSync(OLD_FILE, source)
  return pathToFileURL(OLD_FILE).href
}

function deepEqual(a, b, path = '$') {
  if (a === b) return []
  if (typeof a !== typeof b) return [`${path}: type mismatch (${typeof a} vs ${typeof b})`]
  if (a === null || b === null) return [`${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`]
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return [`${path}: array mismatch`]
    if (a.length !== b.length) return [`${path}: length ${a.length} vs ${b.length}`]
    return a.flatMap((v, i) => deepEqual(v, b[i], `${path}[${i}]`))
  }
  if (typeof a === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    return [...keys].flatMap((k) => deepEqual(a[k], b[k], `${path}.${k}`))
  }
  return [`${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`]
}

async function main() {
  const oldUrl = loadOldModule()
  let issues = []

  try {
    const oldMod = await import(oldUrl)
    const newMod = await import(pathToFileURL(join(DATA_DIR, 'index.ts')).href)
    const newCatalog = newMod.buildCatalog('business')

    const LOCALES = ['es', 'en']

    for (const locale of LOCALES) {
      issues.push(...deepEqual(oldMod.getDepartments(locale), newCatalog.getDepartments(locale), `getDepartments(${locale})`))
      issues.push(...deepEqual(oldMod.getStages(locale), newCatalog.getStages(locale), `getStages(${locale})`))
      issues.push(...deepEqual(oldMod.getSkills(locale), newCatalog.getSkills(locale), `getSkills(${locale})`))
    }
    issues.push(...deepEqual(oldMod.getCounts(), newCatalog.getCounts(), 'getCounts()'))

    // getJobs(): no filter, and every documented filter dimension at every value.
    const sampleCatalog = oldMod.getCounts()
    const presentations = ['staged', 'always_on']
    const autonomies = ['manual', 'assisted', 'autonomous']
    const waves = [1, 2, 3, 4]
    const departments = Object.keys(sampleCatalog.byDepartment)

    for (const locale of LOCALES) {
      issues.push(...deepEqual(oldMod.getJobs(locale), newCatalog.getJobs(locale), `getJobs(${locale})`))
      for (const presentation of presentations) {
        issues.push(...deepEqual(
          oldMod.getJobs(locale, { presentation }),
          newCatalog.getJobs(locale, { presentation }),
          `getJobs(${locale}, {presentation:${presentation}})`,
        ))
      }
      for (const autonomy of autonomies) {
        issues.push(...deepEqual(
          oldMod.getJobs(locale, { autonomy }),
          newCatalog.getJobs(locale, { autonomy }),
          `getJobs(${locale}, {autonomy:${autonomy}})`,
        ))
      }
      for (const wave of waves) {
        issues.push(...deepEqual(
          oldMod.getJobs(locale, { wave }),
          newCatalog.getJobs(locale, { wave }),
          `getJobs(${locale}, {wave:${wave}})`,
        ))
      }
      for (const department of departments) {
        issues.push(...deepEqual(
          oldMod.getJobs(locale, { department }),
          newCatalog.getJobs(locale, { department }),
          `getJobs(${locale}, {department:${department}})`,
        ))
      }
    }

    // getJob() / getJobsBySkill() for every id in the catalog.
    const allJobIds = oldMod.getJobs('es').map((j) => j.id)
    const allSkillIds = oldMod.getSkills('es').map((s) => s.id)

    for (const locale of LOCALES) {
      for (const id of allJobIds) {
        issues.push(...deepEqual(oldMod.getJob(id, locale), newCatalog.getJob(id, locale), `getJob(${id}, ${locale})`))
      }
      for (const skillId of allSkillIds) {
        issues.push(...deepEqual(
          oldMod.getJobsBySkill(skillId, locale),
          newCatalog.getJobsBySkill(skillId, locale),
          `getJobsBySkill(${skillId}, ${locale})`,
        ))
        issues.push(...deepEqual(
          oldMod.getSkillDepartment(skillId, locale),
          newCatalog.getSkillDepartment(skillId, locale),
          `getSkillDepartment(${skillId}, ${locale})`,
        ))
      }
    }

    // Unknown ids must still resolve to undefined identically on both sides.
    for (const locale of LOCALES) {
      issues.push(...deepEqual(
        oldMod.getJob('__does-not-exist__', locale),
        newCatalog.getJob('__does-not-exist__', locale),
        `getJob(unknown, ${locale})`,
      ))
    }

    console.log(`Compared ${LOCALES.length} locales × (${allJobIds.length} job ids + ${allSkillIds.length} skill ids) + every documented getJobs() filter.`)
  } finally {
    if (existsSync(OLD_FILE)) unlinkSync(OLD_FILE)
  }

  if (issues.length === 0) {
    console.log('verify-catalog-seam: PASS — buildCatalog(\'business\') is byte-for-byte equivalent to the pre-seam singleton.')
    process.exit(0)
  } else {
    console.error(`verify-catalog-seam: FAIL — ${issues.length} difference(s):`)
    for (const issue of issues.slice(0, 50)) console.error(`  ${issue}`)
    if (issues.length > 50) console.error(`  … and ${issues.length - 50} more`)
    process.exit(1)
  }
}

await main()
