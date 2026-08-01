#!/usr/bin/env node
// Autonomy-map epic (PRP 02) — catalog validator. Runnable node script, not a
// test-framework suite: the app half of this repo has no test runner (see
// epic README "Testing gap"), so this gives the reference's §3 invariants and
// verified totals real teeth without picking a framework this epic isn't
// entitled to choose. Two passes:
//   1. The real catalog (src/features/autonomy/data/*.json) against every
//      invariant and every fixture count from PRPs/epics/autonomy-map/README.md §3.
//   2. Six negative fixtures (scripts/fixtures/autonomy-invalid/) that must
//      each fail with a message naming the specific job id and rule.
// Exits non-zero on any failure, in either pass.

import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const DATA_DIR = join(ROOT, 'src/features/autonomy/data')
const FIXTURES_DIR = join(__dirname, 'fixtures/autonomy-invalid')

function loadJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

// ---- reference §3 verified totals + chart-spec §8 per-department x autonomy ----
const EXPECTED = {
  departments: 7,
  jobs: 165,
  skills: 78,
  byAutonomy: { autonomous: 94, assisted: 35, manual: 36 },
  byPresentation: { staged: 137, always_on: 28 },
  byDepartment: {
    sales: 26, deals: 28, marketing: 27, operations: 23,
    intelligence: 21, customer: 18, 'back-office': 22,
  },
  alwaysOnPerDepartment: 4,
  deptAutonomy: {
    sales: { autonomous: 19, assisted: 3, manual: 4 },
    deals: { autonomous: 19, assisted: 4, manual: 5 },
    marketing: { autonomous: 18, assisted: 5, manual: 4 },
    operations: { autonomous: 11, assisted: 7, manual: 5 },
    intelligence: { autonomous: 12, assisted: 4, manual: 5 },
    customer: { autonomous: 5, assisted: 6, manual: 7 },
    'back-office': { autonomous: 10, assisted: 6, manual: 6 },
  },
}

/**
 * Structural + cross-locale invariant checks (reference §3, invariants 1-5).
 * Pure function: {catalog, copyByLocale} -> Issue[]. Used both against the
 * real catalog and against every negative fixture below.
 */
export function validateCatalog(catalog, copyByLocale) {
  const issues = []
  const jobIds = new Set()
  const skillSet = new Set(catalog.skills)

  for (const job of catalog.jobs) {
    if (jobIds.has(job.id)) {
      issues.push({ rule: 'duplicate-job-id', message: `duplicate job id: ${job.id}` })
    }
    jobIds.add(job.id)

    const waveNull = job.wave === null
    const alwaysOn = job.presentation === 'always_on'
    const stageNull = job.stage === null
    if (waveNull !== alwaysOn || stageNull !== alwaysOn) {
      issues.push({
        rule: 'wave-presentation-stage-consistency',
        message: `${job.id}: wave/presentation/stage inconsistent (wave=${JSON.stringify(job.wave)}, presentation=${job.presentation}, stage=${JSON.stringify(job.stage)})`,
      })
    }

    if (alwaysOn) {
      if (job.autonomy !== 'manual') {
        issues.push({ rule: 'always-on-autonomy', message: `${job.id}: always_on job must have autonomy 'manual', got '${job.autonomy}'` })
      }
      if (!job.archetype) {
        issues.push({ rule: 'always-on-archetype', message: `${job.id}: always_on job must have a non-null archetype` })
      }
      if (job.skills && job.skills.length > 0) {
        issues.push({ rule: 'always-on-nonempty-skills', message: `${job.id}: always_on job must have empty skills[], got [${job.skills.join(', ')}]` })
      }
    }

    for (const skillId of job.skills ?? []) {
      if (!skillSet.has(skillId)) {
        issues.push({ rule: 'unresolved-skill-id', message: `${job.id}: references unknown skill id '${skillId}'` })
      }
    }
  }

  // Invariant 3's prose half (replaces/ladder/how_to_run) lives in copy.*.json,
  // not catalog.json — checked per locale that actually defines the job.
  // Also catches copy entries that outlived a removed job (orphan check,
  // PRP 02 §"Re-import behaviour").
  for (const [locale, copy] of Object.entries(copyByLocale)) {
    for (const job of catalog.jobs) {
      if (job.presentation !== 'always_on') continue
      const c = copy.jobs?.[job.id]
      if (!c) continue
      if (c.replaces) {
        issues.push({ rule: 'always-on-nonempty-replaces', message: `${job.id} (${locale}): always_on job must have empty replaces` })
      }
      if (c.how_to_run) {
        issues.push({ rule: 'always-on-nonempty-how-to-run', message: `${job.id} (${locale}): always_on job must have empty how_to_run` })
      }
      const ladder = c.ladder ?? {}
      if (ladder.manual || ladder.assisted || ladder.autonomous) {
        issues.push({ rule: 'always-on-nonempty-ladder', message: `${job.id} (${locale}): always_on job must have an empty ladder` })
      }
    }
    for (const id of Object.keys(copy.jobs ?? {})) {
      if (!jobIds.has(id)) {
        issues.push({ rule: 'orphan-copy-job', message: `copy (${locale}) has job '${id}' which does not exist in catalog.json` })
      }
    }
  }

  return issues
}

function computeCounts(catalog) {
  const byAutonomy = { manual: 0, assisted: 0, autonomous: 0 }
  const byPresentation = { staged: 0, always_on: 0 }
  const byDepartment = {}
  const alwaysOnByDepartment = {}
  const deptAutonomy = {}
  for (const j of catalog.jobs) {
    byAutonomy[j.autonomy] = (byAutonomy[j.autonomy] ?? 0) + 1
    byPresentation[j.presentation] = (byPresentation[j.presentation] ?? 0) + 1
    byDepartment[j.department] = (byDepartment[j.department] ?? 0) + 1
    if (j.presentation === 'always_on') {
      alwaysOnByDepartment[j.department] = (alwaysOnByDepartment[j.department] ?? 0) + 1
    }
    deptAutonomy[j.department] ??= { manual: 0, assisted: 0, autonomous: 0 }
    deptAutonomy[j.department][j.autonomy]++
  }
  return { byAutonomy, byPresentation, byDepartment, alwaysOnByDepartment, deptAutonomy }
}

function checkCounts(catalog) {
  const errs = []
  const c = computeCounts(catalog)

  if (catalog.departments.length !== EXPECTED.departments) {
    errs.push(`departments: expected ${EXPECTED.departments}, got ${catalog.departments.length}`)
  }
  if (catalog.jobs.length !== EXPECTED.jobs) {
    errs.push(`jobs: expected ${EXPECTED.jobs}, got ${catalog.jobs.length}`)
  }
  if (catalog.skills.length !== EXPECTED.skills) {
    errs.push(`skills: expected ${EXPECTED.skills}, got ${catalog.skills.length}`)
  }
  for (const key of ['autonomous', 'assisted', 'manual']) {
    if (c.byAutonomy[key] !== EXPECTED.byAutonomy[key]) {
      errs.push(`byAutonomy.${key}: expected ${EXPECTED.byAutonomy[key]}, got ${c.byAutonomy[key]}`)
    }
  }
  for (const key of ['staged', 'always_on']) {
    if (c.byPresentation[key] !== EXPECTED.byPresentation[key]) {
      errs.push(`byPresentation.${key}: expected ${EXPECTED.byPresentation[key]}, got ${c.byPresentation[key]}`)
    }
  }
  for (const dept of Object.keys(EXPECTED.byDepartment)) {
    if (c.byDepartment[dept] !== EXPECTED.byDepartment[dept]) {
      errs.push(`byDepartment.${dept}: expected ${EXPECTED.byDepartment[dept]}, got ${c.byDepartment[dept]}`)
    }
    if ((c.alwaysOnByDepartment[dept] ?? 0) !== EXPECTED.alwaysOnPerDepartment) {
      errs.push(`alwaysOnByDepartment.${dept}: expected ${EXPECTED.alwaysOnPerDepartment}, got ${c.alwaysOnByDepartment[dept] ?? 0}`)
    }
    for (const level of ['autonomous', 'assisted', 'manual']) {
      const expected = EXPECTED.deptAutonomy[dept][level]
      const got = c.deptAutonomy[dept]?.[level] ?? 0
      if (got !== expected) {
        errs.push(`deptAutonomy.${dept}.${level}: expected ${expected}, got ${got} (chart-spec §8)`)
      }
    }
  }
  return errs
}

function coverageReport(catalog, copy, locale) {
  const jobIds = catalog.jobs.map((j) => j.id)
  const jobsCovered = jobIds.filter((id) => copy.jobs?.[id]).length
  const skillsCovered = catalog.skills.filter((id) => copy.skills?.[id]).length
  console.log(
    `  ${locale}: jobs ${jobsCovered}/${jobIds.length} (${Math.round((100 * jobsCovered) / jobIds.length)}%), ` +
    `skills ${skillsCovered}/${catalog.skills.length} (${Math.round((100 * skillsCovered) / catalog.skills.length)}%)`,
  )
  return { jobsCovered, jobsTotal: jobIds.length, skillsCovered, skillsTotal: catalog.skills.length }
}

function runReal() {
  const catalog = loadJson(join(DATA_DIR, 'catalog.json'))
  const copyEs = loadJson(join(DATA_DIR, 'copy.es.json'))
  const copyEn = loadJson(join(DATA_DIR, 'copy.en.json'))

  const issues = validateCatalog(catalog, { es: copyEs, en: copyEn })
  const countErrs = checkCounts(catalog)

  console.log('=== autonomy catalog: real data ===')
  if (issues.length === 0) {
    console.log('invariants: OK (0 issues)')
  } else {
    console.error(`invariants: ${issues.length} issue(s):`)
    for (const i of issues) console.error(`  [${i.rule}] ${i.message}`)
  }
  if (countErrs.length === 0) {
    console.log('fixture counts (reference §3 / chart-spec §8): OK')
  } else {
    console.error(`fixture counts: ${countErrs.length} mismatch(es):`)
    for (const e of countErrs) console.error(`  ${e}`)
  }

  console.log('coverage (informational — PRP 03 fills this in):')
  coverageReport(catalog, copyEs, 'es')
  coverageReport(catalog, copyEn, 'en')

  return issues.length === 0 && countErrs.length === 0
}

function runFixtures() {
  const baseCatalog = loadJson(join(FIXTURES_DIR, 'base-catalog.json'))
  const baseCopy = loadJson(join(FIXTURES_DIR, 'base-copy.json'))
  const dirs = readdirSync(FIXTURES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))

  console.log('\n=== autonomy catalog: negative fixtures ===')
  let allPassed = true
  for (const dir of dirs) {
    const fdir = join(FIXTURES_DIR, dir.name)
    const metaPath = join(fdir, 'meta.json')
    if (!existsSync(metaPath)) continue // base-catalog.json/base-copy.json live one level up, not a fixture dir

    const meta = loadJson(metaPath)
    const catalogPath = join(fdir, 'catalog.json')
    const copyPath = join(fdir, 'copy.json')
    const catalog = existsSync(catalogPath) ? loadJson(catalogPath) : baseCatalog
    const copy = existsSync(copyPath) ? loadJson(copyPath) : baseCopy

    const issues = validateCatalog(catalog, { es: copy, en: copy })
    const matched = issues.some((i) => i.rule === meta.rule && i.message.includes(meta.expectSubstring))
    if (matched) {
      console.log(`  OK  [${dir.name}] ${meta.description}`)
    } else {
      allPassed = false
      console.error(`  FAIL [${dir.name}] expected rule '${meta.rule}' naming '${meta.expectSubstring}'`)
      console.error(`       got: ${JSON.stringify(issues)}`)
    }
  }
  return allPassed
}

const realOk = runReal()
const fixturesOk = runFixtures()

if (realOk && fixturesOk) {
  console.log('\nvalidate-autonomy-catalog: PASS')
  process.exit(0)
} else {
  console.error('\nvalidate-autonomy-catalog: FAIL')
  process.exit(1)
}
