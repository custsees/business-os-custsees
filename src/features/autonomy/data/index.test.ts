import { describe, it, expect } from 'vitest'
import { buildCatalog } from './index'

// software-dev-department epic — the first test for the catalog data layer
// itself. Generic across both catalogs rather than hardcoded to one
// department's job/blueprint counts, so it stays a durable regression guard
// instead of going stale the next time content changes.
describe.each([['business'], ['family']] as const)('buildCatalog(%s)', (mode) => {
  const catalog = buildCatalog(mode)

  it('every staged job with a blueprint resolves to a real, catalogued blueprint', () => {
    // Not asserting the blueprint's own department matches the job's — a
    // blueprint can legitimately be shared across departments (e.g.
    // 'meeting-intelligence-engineer' is owned by both deals--call-capture
    // and operations--transcript-processing), so getBlueprintDepartment()
    // picking one owner isn't a resolution failure.
    for (const job of catalog.getJobs('es')) {
      if (job.presentation !== 'staged' || !job.blueprint) continue
      const blueprint = catalog.getBlueprint(job.blueprint, 'es')
      expect(blueprint, `${job.id} references unresolved blueprint '${job.blueprint}'`).toBeTruthy()
    }
  })

  it('every department has at least one job and resolves in both locales', () => {
    for (const dept of catalog.getDepartments('es')) {
      const jobs = catalog.getJobs('es').filter((j) => j.department === dept.id)
      expect(jobs.length, `department '${dept.id}' has no jobs`).toBeGreaterThan(0)
      expect(catalog.getDepartments('en').some((d) => d.id === dept.id)).toBe(true)
    }
  })

  it('always_on jobs have a null blueprint and staged jobs have a non-null one', () => {
    for (const job of catalog.getJobs('es')) {
      if (job.presentation === 'always_on') expect(job.blueprint, job.id).toBeNull()
      else expect(job.blueprint, job.id).not.toBeNull()
    }
  })
})
