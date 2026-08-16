import { describe, expect, it } from 'vitest'
import { buildCatalog } from '../data'
import { demoAutonomyOverlay } from './data'

// Generated relative to whichever catalog/mode is active (demo-mode epic,
// PRP 07) — never hardcoded to business, since the autonomy-family-mode
// epic already paid once for that exact assumption elsewhere in this
// codebase. Run every assertion against BOTH modes.
describe.each(['business', 'family'] as const)('demoAutonomyOverlay(%s)', (mode) => {
  const catalog = buildCatalog(mode)

  it('every overlay row references a real staged job id in this catalog', () => {
    const overlay = demoAutonomyOverlay(catalog, 'en')
    const stagedIds = new Set(catalog.getJobs('en', { presentation: 'staged' }).map((j) => j.id))
    for (const jobId of Object.keys(overlay)) {
      expect(stagedIds.has(jobId)).toBe(true)
    }
  })

  it('never marks an always_on job live or in_development', () => {
    const overlay = demoAutonomyOverlay(catalog, 'en')
    const alwaysOnIds = new Set(catalog.getJobs('en', { presentation: 'always_on' }).map((j) => j.id))
    for (const jobId of Object.keys(overlay)) {
      expect(alwaysOnIds.has(jobId)).toBe(false)
    }
  })

  it('produces a genuine mix of live, in_development, and absent (not_started) jobs', () => {
    const overlay = demoAutonomyOverlay(catalog, 'en')
    const statuses = Object.values(overlay).map((s) => s.status)
    expect(statuses).toContain('live')
    expect(statuses).toContain('in_development')
    const stagedCount = catalog.getJobs('en', { presentation: 'staged' }).length
    expect(Object.keys(overlay).length).toBeLessThan(stagedCount) // some staged jobs stay absent
  })

  it('spans at least 4 different linked-evidence kinds across live jobs', () => {
    const overlay = demoAutonomyOverlay(catalog, 'en')
    const kinds = new Set(Object.values(overlay).map((s) => s.linkedKind).filter((k): k is NonNullable<typeof k> => k !== null))
    expect(kinds.size).toBeGreaterThanOrEqual(4)
  })

  it('every linked entry carries a matching ref and label, never one without the other', () => {
    const overlay = demoAutonomyOverlay(catalog, 'en')
    for (const state of Object.values(overlay)) {
      if (state.linkedKind) {
        expect(state.linkedRef).toBeTruthy()
        expect(state.linkedLabel).toBeTruthy()
      } else {
        expect(state.linkedRef).toBeNull()
        expect(state.linkedLabel).toBeNull()
      }
    }
  })

  it('is deterministic — same catalog and locale select the identical jobs, statuses, and links', () => {
    // `updatedAt` is `new Date().toISOString()` at generation time, so it's
    // excluded here on purpose — this asserts the SELECTION logic is
    // deterministic, not the wall-clock timestamp.
    const strip = (overlay: Record<string, ReturnType<typeof demoAutonomyOverlay>[string]>) =>
      Object.fromEntries(Object.entries(overlay).map(([id, s]) => [id, { ...s, updatedAt: undefined }]))
    const a = demoAutonomyOverlay(catalog, 'en')
    const b = demoAutonomyOverlay(catalog, 'en')
    expect(strip(a)).toEqual(strip(b))
  })
})
