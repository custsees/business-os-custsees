import catalogJson from './catalog.json'
import copyEs from './copy.es.json'
import copyEn from './copy.en.json'
import type { AutonomyMode } from '@/lib/modules'

/**
 * Canonical job data layer (autonomy-map epic, PRP 02; catalog-seam PRP 01 of
 * the autonomy-family-mode epic). Everything downstream reads through
 * `buildCatalog(mode)` (or `useCatalog()` client-side, `getActiveCatalog()`
 * server-side — see CatalogProvider.tsx / server.ts). No framework imports
 * here on purpose — this is pure data + accessors, safe to import from the
 * app, the validator script, or a future daemon tool alike.
 *
 * Schema and invariants: PRPs/completed/epics/autonomy-map/README.md §3 /
 * PRPs/completed/epics/autonomy-map/02-canonical-data-layer.md.
 */

export type Autonomy = 'manual' | 'assisted' | 'autonomous'
export type Presentation = 'staged' | 'always_on'
export type Wave = 1 | 2 | 3 | 4 | null
export type Locale = 'es' | 'en'

export interface Department {
  id: string
  name: string
  sub: string
  color: string
}

export interface Stage {
  wave: 1 | 2 | 3 | 4
  name: string
  sub: string
}

export interface Skill {
  id: string
  name: string
  description: string
  requires: string
}

export interface Job {
  id: string
  department: string
  group: string
  name: string
  /** lucide-react component name, e.g. "Target" (PRP 05, catalog.json addendum). */
  icon: string
  autonomy: Autonomy
  wave: Wave
  stage: string | null
  presentation: Presentation
  archetype: string | null
  what_it_does: string
  replaces: string
  why_it_stays_human: string
  ladder: { manual: string; assisted: string; autonomous: string }
  current_rung: Autonomy
  skills: string[]
  skill_names: string[]
  tools: string[]
  how_to_run: string
}

export interface CatalogCounts {
  departments: number
  jobs: number
  skills: number
  byAutonomy: Record<Autonomy, number>
  byPresentation: Record<Presentation, number>
  byDepartment: Record<string, number>
}

export interface JobFilter {
  /** Omitted ⇒ BOTH staged and always_on. Never silently defaults to one. */
  presentation?: Presentation
  autonomy?: Autonomy
  wave?: 1 | 2 | 3 | 4
  department?: string
}

// ---- raw shapes (structure-only; prose lives in copy.*.json) ----

interface RawJob {
  id: string
  department: string
  group: string
  icon: string
  autonomy: Autonomy
  wave: Wave
  stage: string | null
  presentation: Presentation
  archetype: string | null
  skills: string[]
  tools: string[]
}

interface RawCatalog {
  schema_version: string
  stages: { wave: 1 | 2 | 3 | 4 }[]
  departments: { id: string; color: string }[]
  archetypes: string[]
  skills: string[]
  jobs: RawJob[]
}

interface JobCopy {
  name: string
  what_it_does: string
  replaces: string
  why_it_stays_human: string
  ladder: { manual: string; assisted: string; autonomous: string }
  how_to_run: string
}

interface SkillCopy {
  name: string
  description: string
  requires: string
}

interface LocaleCopy {
  departments: Record<string, { name: string; sub: string }>
  stages: Record<string, { name: string; sub: string }>
  archetypes: Record<string, string>
  skills: Record<string, SkillCopy>
  jobs: Record<string, JobCopy>
}

const OTHER_LOCALE: Record<Locale, Locale> = { es: 'en', en: 'es' }

/** Missing prose falls back es->en->id, and the fallback is visibly marked —
 * never rendered as an empty string (PRP 02 acceptance). */
function resolveString(value: string | undefined, fallback: string | undefined, missingMarker: string): string {
  if (value) return value
  if (fallback) return `${fallback} ${missingMarker}`
  return missingMarker
}

/**
 * One typed accessor surface over one loaded catalog+copy pair. Every
 * accessor keeps the exact name and signature the pre-seam singleton had —
 * call sites migrate from `getDepartments(locale)` to
 * `catalog.getDepartments(locale)`, nothing more.
 */
export interface Catalog {
  /** Which catalog this is — read by state-scoping (autonomy-family-mode PRP 05). */
  readonly mode: AutonomyMode
  getDepartments(locale?: Locale): Department[]
  getStages(locale?: Locale): Stage[]
  getSkill(id: string, locale?: Locale): Skill | undefined
  getSkills(locale?: Locale): Skill[]
  getJobsBySkill(skillId: string, locale?: Locale): Job[]
  getSkillDepartment(skillId: string, locale?: Locale): Department | undefined
  getJobs(locale?: Locale, filter?: JobFilter): Job[]
  getJob(id: string, locale?: Locale): Job | undefined
  getJobsByDepartment(departmentId: string, locale?: Locale, filter?: Omit<JobFilter, 'department'>): Job[]
  getCounts(): CatalogCounts
}

interface CatalogSource {
  catalog: RawCatalog
  copy: Record<Locale, LocaleCopy>
}

const businessSource = (): CatalogSource => ({
  catalog: catalogJson as RawCatalog,
  copy: { es: copyEs as LocaleCopy, en: copyEn as LocaleCopy },
})

/**
 * Per-mode raw source. `family` intentionally points at the SAME business
 * JSON as of this PRP — autonomy-family-mode PRP 01 (catalog seam) ships with
 * zero behaviour change by design; PRP 03 swaps this entry for a real
 * catalog.family.json / copy.family.*.json pair. Until then, selecting
 * family mode renders business content rather than throwing, so this PRP's
 * acceptance criterion (business mode byte-identical) is checkable in
 * isolation from any family content work.
 */
const SOURCES: Record<AutonomyMode, () => CatalogSource> = {
  business: businessSource,
  family: businessSource,
}

function buildCatalogImpl(mode: AutonomyMode): Catalog {
  const { catalog, copy: COPY } = SOURCES[mode]()

  function buildSkill(id: string, locale: Locale): Skill {
    const copy = COPY[locale]
    const other = COPY[OTHER_LOCALE[locale]]
    const c = copy.skills[id]
    const oc = other.skills[id]
    return {
      id,
      name: resolveString(c?.name, oc?.name, `[${id}]`),
      description: resolveString(c?.description, oc?.description, '[missing]'),
      requires: resolveString(c?.requires, oc?.requires, ''),
    }
  }

  function buildJob(raw: RawJob, locale: Locale): Job {
    const copy = COPY[locale]
    const other = COPY[OTHER_LOCALE[locale]]
    const c = copy.jobs[raw.id]
    const oc = other.jobs[raw.id]
    const emptyLadder = { manual: '', assisted: '', autonomous: '' }
    return {
      id: raw.id,
      department: raw.department,
      group: raw.group,
      name: resolveString(c?.name, oc?.name, `[${raw.id}]`),
      icon: raw.icon,
      autonomy: raw.autonomy,
      wave: raw.wave,
      stage: raw.stage,
      presentation: raw.presentation,
      archetype: raw.archetype,
      what_it_does: resolveString(c?.what_it_does, oc?.what_it_does, '[missing]'),
      // always_on jobs carry empty replaces/ladder/how_to_run by invariant —
      // never sourced from copy even if a translator accidentally fills them.
      replaces: raw.presentation === 'always_on' ? '' : resolveString(c?.replaces, oc?.replaces, '[missing]'),
      why_it_stays_human:
        raw.presentation === 'always_on'
          ? resolveString(
              copy.archetypes[raw.archetype ?? ''],
              other.archetypes[raw.archetype ?? ''],
              '[missing]',
            )
          : raw.autonomy === 'manual'
            ? resolveString(c?.why_it_stays_human, oc?.why_it_stays_human, '[missing]')
            : '',
      ladder: raw.presentation === 'always_on' ? emptyLadder : (c?.ladder ?? oc?.ladder ?? emptyLadder),
      current_rung: raw.autonomy,
      skills: raw.skills,
      skill_names: raw.skills.map((id) => buildSkill(id, locale).name),
      tools: raw.tools,
      how_to_run: raw.presentation === 'always_on' ? '' : resolveString(c?.how_to_run, oc?.how_to_run, '[missing]'),
    }
  }

  function getDepartments(locale: Locale = 'es'): Department[] {
    const copy = COPY[locale]
    const other = COPY[OTHER_LOCALE[locale]]
    return catalog.departments.map((d) => {
      const c = copy.departments[d.id]
      const oc = other.departments[d.id]
      return {
        id: d.id,
        color: d.color,
        name: resolveString(c?.name, oc?.name, `[${d.id}]`),
        sub: resolveString(c?.sub, oc?.sub, ''),
      }
    })
  }

  function getStages(locale: Locale = 'es'): Stage[] {
    const copy = COPY[locale]
    const other = COPY[OTHER_LOCALE[locale]]
    return catalog.stages.map((s) => {
      const key = String(s.wave)
      const c = copy.stages[key]
      const oc = other.stages[key]
      return {
        wave: s.wave,
        name: resolveString(c?.name, oc?.name, `[stage ${s.wave}]`),
        sub: resolveString(c?.sub, oc?.sub, ''),
      }
    })
  }

  function getSkill(id: string, locale: Locale = 'es'): Skill | undefined {
    if (!catalog.skills.includes(id)) return undefined
    return buildSkill(id, locale)
  }

  function getSkills(locale: Locale = 'es'): Skill[] {
    return catalog.skills.map((id) => buildSkill(id, locale))
  }

  function getJobsBySkill(skillId: string, locale: Locale = 'es'): Job[] {
    return catalog.jobs
      .filter((j) => j.skills.includes(skillId))
      .map((j) => buildJob(j, locale))
  }

  function getSkillDepartment(skillId: string, locale: Locale = 'es'): Department | undefined {
    const job = catalog.jobs.find((j) => j.skills.includes(skillId))
    if (!job) return undefined
    return getDepartments(locale).find((d) => d.id === job.department)
  }

  function getJobs(locale: Locale = 'es', filter: JobFilter = {}): Job[] {
    return catalog.jobs
      .filter((j) => filter.presentation === undefined || j.presentation === filter.presentation)
      .filter((j) => filter.autonomy === undefined || j.autonomy === filter.autonomy)
      .filter((j) => filter.wave === undefined || j.wave === filter.wave)
      .filter((j) => filter.department === undefined || j.department === filter.department)
      .map((j) => buildJob(j, locale))
  }

  function getJob(id: string, locale: Locale = 'es'): Job | undefined {
    const raw = catalog.jobs.find((j) => j.id === id)
    return raw ? buildJob(raw, locale) : undefined
  }

  function getJobsByDepartment(departmentId: string, locale: Locale = 'es', filter: Omit<JobFilter, 'department'> = {}): Job[] {
    return getJobs(locale, { ...filter, department: departmentId })
  }

  function getCounts(): CatalogCounts {
    const byAutonomy: Record<Autonomy, number> = { manual: 0, assisted: 0, autonomous: 0 }
    const byPresentation: Record<Presentation, number> = { staged: 0, always_on: 0 }
    const byDepartment: Record<string, number> = {}
    for (const j of catalog.jobs) {
      byAutonomy[j.autonomy]++
      byPresentation[j.presentation]++
      byDepartment[j.department] = (byDepartment[j.department] ?? 0) + 1
    }
    return {
      departments: catalog.departments.length,
      jobs: catalog.jobs.length,
      skills: catalog.skills.length,
      byAutonomy,
      byPresentation,
      byDepartment,
    }
  }

  return {
    mode,
    getDepartments,
    getStages,
    getSkill,
    getSkills,
    getJobsBySkill,
    getSkillDepartment,
    getJobs,
    getJob,
    getJobsByDepartment,
    getCounts,
  }
}

const catalogCache = new Map<AutonomyMode, Catalog>()

/** Both modes are static JSON with no I/O — memoized per mode so repeated
 * calls (every render, every request) don't re-run the buildJob closures. */
export function buildCatalog(mode: AutonomyMode): Catalog {
  let built = catalogCache.get(mode)
  if (!built) {
    built = buildCatalogImpl(mode)
    catalogCache.set(mode, built)
  }
  return built
}

// ---- deprecated top-level accessors -----------------------------------
//
// Thin wrappers over buildCatalog('business'), kept ONLY so call sites can
// migrate incrementally to useCatalog()/getActiveCatalog() across this PRP's
// phases without every commit needing to touch every caller at once. Removed
// once the last call site migrates (autonomy-family-mode PRP 01, final
// phase) — if you're adding a new call site, use useCatalog() or
// getActiveCatalog() instead of these.

const businessCatalog = buildCatalog('business')

export const getDepartments = businessCatalog.getDepartments
export const getStages = businessCatalog.getStages
export const getSkill = businessCatalog.getSkill
export const getSkills = businessCatalog.getSkills
export const getJobsBySkill = businessCatalog.getJobsBySkill
export const getSkillDepartment = businessCatalog.getSkillDepartment
export const getJobs = businessCatalog.getJobs
export const getJob = businessCatalog.getJob
export const getJobsByDepartment = businessCatalog.getJobsByDepartment
export const getCounts = businessCatalog.getCounts

