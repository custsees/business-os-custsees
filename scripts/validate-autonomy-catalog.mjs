#!/usr/bin/env node
// Autonomy-map epic (PRP 02) — catalog validator, parameterized per catalog
// since autonomy-family-mode PRP 03. Runnable node script, not a
// test-framework suite: the app half of this repo has no test runner (see
// epic README "Testing gap"), so this gives the reference's §3 invariants and
// verified totals real teeth without picking a framework this epic isn't
// entitled to choose. Three passes:
//   1. Every catalog in CATALOGS (below) against every invariant and its own
//      frozen EXPECTED counts.
//   2. Six negative fixtures (scripts/fixtures/autonomy-invalid/) that must
//      each fail with a message naming the specific job id and rule — run
//      once, not per catalog (they are catalog-agnostic).
// Exits non-zero on any failure, in any pass, for any catalog.

import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const DATA_DIR = join(ROOT, 'src/features/autonomy/data')
const FIXTURES_DIR = join(__dirname, 'fixtures/autonomy-invalid')
const SOURCE_PATH = join(ROOT, 'docs/skilltree-reference/skilltree-reference/skilltree_jobs_canonical.json')

// icon-registry.ts is TS; importing it from this .mjs script would need the
// same --experimental-strip-types dance as verify-catalog-seam.mjs for one
// array. Duplicated here instead, with icon-registry.ts named as the source
// of truth — keep the two in sync when either changes (autonomy-family-mode
// PRP 03).
const ICON_REGISTRY_KEYS = new Set([
  'AlertTriangle', 'ArrowRightCircle', 'BadgeCheck', 'BadgeDollarSign', 'BarChart3', 'BookUser',
  'Building2', 'CalendarClock', 'Captions', 'CircleDollarSign', 'ClipboardList', 'Database',
  'DollarSign', 'FileBarChart', 'FileEdit', 'FileScan', 'FileSearch', 'FileText', 'FlaskConical',
  'Gauge', 'Globe', 'Globe2', 'Handshake', 'Heart', 'HelpCircle', 'Image', 'Inbox', 'LayoutDashboard',
  'LayoutTemplate', 'ListChecks', 'Magnet', 'Mail', 'Megaphone', 'MessageCircle', 'MessageSquare',
  'PenLine', 'Phone', 'Plug', 'Presentation', 'Radar', 'Receipt', 'RefreshCw', 'Repeat', 'Rocket',
  'RotateCw', 'Scale', 'Search', 'Send', 'Settings2', 'Share2', 'ShieldCheck', 'ShieldQuestion',
  'Sparkles', 'Target', 'TrendingDown', 'TrendingUp', 'UploadCloud', 'UserPlus', 'UserSearch',
  'Users', 'Users2', 'Video', 'Wallet', 'Waypoints', 'Workflow', 'Zap',
  'Home', 'Utensils', 'ShoppingCart', 'Baby', 'Dog', 'HeartPulse', 'Pill', 'Stethoscope',
  'GraduationCap', 'Car', 'Plane', 'Luggage', 'Wrench', 'Trash2', 'Shirt', 'Bed', 'Lightbulb',
  'Thermometer', 'PiggyBank', 'KeyRound',
  'Apple', 'Backpack', 'BookOpen', 'CalendarDays', 'ClipboardCheck', 'Gift', 'HardDrive',
  'Package', 'PawPrint', 'ScrollText', 'Smartphone', 'Snowflake', 'Syringe',
  'Code2', 'GitBranch', 'GitPullRequest', 'Bug', 'TestTube2', 'Boxes', 'Cloud',
])

function loadJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

// ---- reference §3 verified totals + chart-spec §8 per-department x autonomy ----
// software-dev-department epic (2026-08-06) added the 8th department: 24
// staged jobs + 4 always-on jobs, 12 new blueprints. Its own deptAutonomy
// split (13 autonomous / 10 assisted / 5 manual, the 5 manual being the 4
// always-on jobs plus 1 staged job — "agent-capability-publishing", kept
// manual per that job's own why_it_stays_human) was authored fresh, not
// copied from a reference — there is no chart-spec entry for this department.
const BUSINESS_EXPECTED = {
  departments: 8,
  jobs: 198,
  blueprints: 91,
  byAutonomy: { autonomous: 108, assisted: 49, manual: 41 },
  byPresentation: { staged: 166, always_on: 32 },
  byDepartment: {
    sales: 26, deals: 28, marketing: 27, operations: 28,
    intelligence: 21, customer: 18, 'back-office': 22, 'software-dev': 28,
  },
  alwaysOnPerDepartment: 4,
  deptAutonomy: {
    sales: { autonomous: 19, assisted: 3, manual: 4 },
    deals: { autonomous: 19, assisted: 4, manual: 5 },
    marketing: { autonomous: 18, assisted: 5, manual: 4 },
    operations: { autonomous: 12, assisted: 11, manual: 5 },
    intelligence: { autonomous: 12, assisted: 4, manual: 5 },
    customer: { autonomous: 5, assisted: 6, manual: 7 },
    'back-office': { autonomous: 10, assisted: 6, manual: 6 },
    'software-dev': { autonomous: 13, assisted: 10, manual: 5 },
  },
}

// Frozen from the authored data (autonomy-family-mode PRP 03) — a regression
// guard, not a target: catches an accidental job/skill deletion later, so it
// was written down after catalog.family.json was final, not guessed before.
const FAMILY_EXPECTED = {
  departments: 7,
  jobs: 84,
  blueprints: 41,
  byAutonomy: { autonomous: 30, assisted: 20, manual: 34 },
  byPresentation: { staged: 56, always_on: 28 },
  byDepartment: {
    home: 12, money: 12, food: 12, health: 12, care: 12, time: 12, records: 12,
  },
  alwaysOnPerDepartment: 4,
  deptAutonomy: {
    home: { autonomous: 4, assisted: 3, manual: 5 },
    money: { autonomous: 5, assisted: 2, manual: 5 },
    food: { autonomous: 4, assisted: 3, manual: 5 },
    health: { autonomous: 4, assisted: 3, manual: 5 },
    care: { autonomous: 3, assisted: 4, manual: 5 },
    time: { autonomous: 5, assisted: 3, manual: 4 },
    records: { autonomous: 5, assisted: 2, manual: 5 },
  },
}

const CATALOGS = [
  {
    id: 'business',
    catalog: 'catalog.json',
    copy: { es: 'copy.es.json', en: 'copy.en.json' },
    expected: BUSINESS_EXPECTED,
    provenanceSource: SOURCE_PATH,
  },
  {
    id: 'family',
    catalog: 'catalog.family.json',
    copy: { es: 'copy.family.es.json', en: 'copy.family.en.json' },
    expected: FAMILY_EXPECTED,
    // D9 (autonomy-family-mode README §0.3) — no SkillTree source to have
    // copied from; family content is original by construction.
    provenanceSource: null,
  },
]

/**
 * Structural + cross-locale invariant checks (reference §3, invariants 1-5).
 * Pure function: {catalog, copyByLocale} -> Issue[]. Used both against the
 * real catalog and against every negative fixture below.
 */
export function validateCatalog(catalog, copyByLocale) {
  const issues = []
  const jobIds = new Set()
  const blueprintSet = new Set(catalog.blueprints)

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
      if (job.blueprint) {
        issues.push({ rule: 'always-on-nonempty-blueprint', message: `${job.id}: always_on job must have a null blueprint, got '${job.blueprint}'` })
      }
    }

    if (job.blueprint && !blueprintSet.has(job.blueprint)) {
      issues.push({ rule: 'unresolved-blueprint-id', message: `${job.id}: references unknown blueprint id '${job.blueprint}'` })
    }

    // autonomy-family-mode PRP 02/03: a job icon not in the registry
    // silently renders Circle — the same class of invisible bug as the
    // grey-department one. Fixtures have no `icon` field, so skip there.
    if (job.icon !== undefined && !ICON_REGISTRY_KEYS.has(job.icon)) {
      issues.push({ rule: 'unresolved-icon', message: `${job.id}: icon '${job.icon}' is not in lib/icon-registry.ts` })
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

function checkCounts(catalog, EXPECTED) {
  const errs = []
  const c = computeCounts(catalog)

  if (catalog.departments.length !== EXPECTED.departments) {
    errs.push(`departments: expected ${EXPECTED.departments}, got ${catalog.departments.length}`)
  }
  if (catalog.jobs.length !== EXPECTED.jobs) {
    errs.push(`jobs: expected ${EXPECTED.jobs}, got ${catalog.jobs.length}`)
  }
  if (catalog.blueprints.length !== EXPECTED.blueprints) {
    errs.push(`blueprints: expected ${EXPECTED.blueprints}, got ${catalog.blueprints.length}`)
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

// Business's placeholders are stamped "PRP 03" (the old autonomy-map epic's
// content PRP); family's are stamped "PRP 04" (this epic's content PRP,
// autonomy-family-mode README's PRP table). Both are recognised so either
// catalog's coverage report is meaningful regardless of which one still has
// pending prose.
const PLACEHOLDER_MARKERS = [
  '[content pending — PRP 03]', '[contenido pendiente — PRP 03]',
  '[content pending — PRP 04]', '[contenido pendiente — PRP 04]',
]

/** A job/skill counts as "covered" once its content is real prose, not a
 * placeholder — existence alone is meaningless once every job has an entry. */
function isPlaceholder(value) {
  return typeof value === 'string' && PLACEHOLDER_MARKERS.some((m) => value.includes(m))
}

/** always_on jobs are correctly EMPTY per invariant 3 — nothing to author
 * beyond the name, so they count as covered as soon as they exist and hold
 * no leftover placeholder. Staged jobs need real (non-placeholder) prose in
 * at least one field to count. */
function jobIsAuthored(job, presentation) {
  if (!job) return false
  const fields = [job.what_it_does, job.replaces, job.why_it_stays_human, job.how_to_run, job.ladder?.manual, job.ladder?.assisted, job.ladder?.autonomous]
  if (presentation === 'always_on') return !fields.some((f) => isPlaceholder(f))
  return fields.some((f) => f) && !fields.some((f) => isPlaceholder(f))
}

function blueprintIsAuthored(blueprint) {
  return !!blueprint && !isPlaceholder(blueprint.description)
}

function coverageReport(catalog, copy, locale) {
  const jobIds = catalog.jobs.map((j) => j.id)
  const jobsCovered = catalog.jobs.filter((j) => jobIsAuthored(copy.jobs?.[j.id], j.presentation)).length
  const blueprintsCovered = catalog.blueprints.filter((id) => blueprintIsAuthored(copy.blueprints?.[id])).length
  console.log(
    `  ${locale}: jobs ${jobsCovered}/${jobIds.length} (${Math.round((100 * jobsCovered) / jobIds.length)}%), ` +
    `blueprints ${blueprintsCovered}/${catalog.blueprints.length} (${Math.round((100 * blueprintsCovered) / catalog.blueprints.length)}%)`,
  )
  return { jobsCovered, jobsTotal: jobIds.length, blueprintsCovered, blueprintsTotal: catalog.blueprints.length }
}

/**
 * Provenance guard (PRP 03 §"Provenance guard"): fails on any run of >= 8
 * consecutive words shared verbatim with the SkillTree source, proving the
 * content was rewritten rather than lightly edited. A short allowlist covers
 * unavoidable terms (job/department/stage names — the standard term for the
 * thing, not marketing prose).
 */
const PROVENANCE_ALLOWLIST = new Set([
  // job/department/stage names are standard industry terms, not prose —
  // exact-name overlap with the source is expected and fine.
])
const SHARED_RUN_THRESHOLD = 8

function words(text) {
  return (text ?? '').toLowerCase().match(/[a-z0-9']+/g) ?? []
}

function longestSharedRun(a, b) {
  const wa = words(a)
  const wb = new Set()
  // Build a rolling window index of b's word n-grams isn't needed for our
  // scale (a few hundred words per field) — direct O(n*m) is plenty fast.
  const wbArr = words(b)
  let best = 0
  for (let i = 0; i < wa.length; i++) {
    for (let j = 0; j < wbArr.length; j++) {
      let k = 0
      while (i + k < wa.length && j + k < wbArr.length && wa[i + k] === wbArr[j + k]) k++
      if (k > best) best = k
    }
  }
  return best
}

function checkProvenance(sourceJobs, sourceSkills, catalog, copyByLocale) {
  const issues = []
  const sourceById = new Map(sourceJobs.map((j) => [j.id, j]))
  const sourceBlueprintById = new Map(sourceSkills.map((s) => [s.id, s]))
  const FIELDS = ['what_it_does', 'replaces', 'why_it_stays_human', 'how_to_run']

  for (const [locale, copy] of Object.entries(copyByLocale)) {
    for (const job of catalog.jobs) {
      const authored = copy.jobs?.[job.id]
      const source = sourceById.get(job.id)
      if (!authored || !source || PROVENANCE_ALLOWLIST.has(job.id)) continue
      for (const field of FIELDS) {
        const run = longestSharedRun(authored[field], source[field])
        if (run >= SHARED_RUN_THRESHOLD) {
          issues.push({ rule: 'provenance', message: `${job.id} (${locale}.${field}): shares a run of ${run} consecutive words with the source — rewrite, don't lightly edit` })
        }
      }
      for (const rung of ['manual', 'assisted', 'autonomous']) {
        const run = longestSharedRun(authored.ladder?.[rung], source.ladder?.[rung])
        if (run >= SHARED_RUN_THRESHOLD) {
          issues.push({ rule: 'provenance', message: `${job.id} (${locale}.ladder.${rung}): shares a run of ${run} consecutive words with the source` })
        }
      }
    }
    for (const blueprintId of catalog.blueprints) {
      const authored = copy.blueprints?.[blueprintId]
      const source = sourceBlueprintById.get(blueprintId)
      if (!authored || !source) continue
      const run = longestSharedRun(authored.description, source.description)
      if (run >= SHARED_RUN_THRESHOLD) {
        issues.push({ rule: 'provenance', message: `${blueprintId} (${locale}.description): shares a run of ${run} consecutive words with the source` })
      }
    }
  }
  return issues
}

function runReal() {
  let allOk = true

  for (const entry of CATALOGS) {
    const catalog = loadJson(join(DATA_DIR, entry.catalog))
    const copyEs = loadJson(join(DATA_DIR, entry.copy.es))
    const copyEn = loadJson(join(DATA_DIR, entry.copy.en))

    const issues = validateCatalog(catalog, { es: copyEs, en: copyEn })
    const countErrs = checkCounts(catalog, entry.expected)

    console.log(`=== autonomy catalog: ${entry.id} ===`)
    if (issues.length === 0) {
      console.log('invariants: OK (0 issues)')
    } else {
      console.error(`invariants: ${issues.length} issue(s):`)
      for (const i of issues) console.error(`  [${i.rule}] ${i.message}`)
    }
    if (countErrs.length === 0) {
      console.log('fixture counts: OK')
    } else {
      console.error(`fixture counts: ${countErrs.length} mismatch(es):`)
      for (const e of countErrs) console.error(`  ${e}`)
    }

    console.log('coverage (informational unless AUTONOMY_REQUIRE_FULL_COVERAGE=1):')
    const esCoverage = coverageReport(catalog, copyEs, 'es')
    const enCoverage = coverageReport(catalog, copyEn, 'en')

    let provenanceIssues = []
    if (entry.provenanceSource) {
      const source = loadJson(entry.provenanceSource)
      provenanceIssues = checkProvenance(source.jobs, source.skills, catalog, { es: copyEs, en: copyEn })
      if (provenanceIssues.length === 0) {
        console.log('provenance (no borrowed source wording): OK')
      } else {
        console.error(`provenance: ${provenanceIssues.length} issue(s) — rewrite, don't lightly edit:`)
        for (const i of provenanceIssues) console.error(`  [${i.rule}] ${i.message}`)
      }
    } else {
      // D9 — explicitly logged, not silently skipped: a passing run must not
      // imply this check ran when it didn't.
      console.log('provenance: SKIPPED (no source to compare against — D9)')
    }

    // Full-completion gate: once every job/skill is authored in both
    // locales, 100% coverage becomes mandatory, not informational.
    const fullyAuthored = esCoverage.jobsCovered === esCoverage.jobsTotal && enCoverage.jobsCovered === enCoverage.jobsTotal
      && esCoverage.blueprintsCovered === esCoverage.blueprintsTotal && enCoverage.blueprintsCovered === enCoverage.blueprintsTotal
    const coverageErrs = []
    if (process.env.AUTONOMY_REQUIRE_FULL_COVERAGE === '1' && !fullyAuthored) {
      coverageErrs.push('AUTONOMY_REQUIRE_FULL_COVERAGE=1 but coverage is not 100% in both locales')
      console.error(`coverage: ${coverageErrs[0]}`)
    }

    console.log('')
    if (issues.length !== 0 || countErrs.length !== 0 || provenanceIssues.length !== 0 || coverageErrs.length !== 0) {
      allOk = false
    }
  }

  return allOk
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
