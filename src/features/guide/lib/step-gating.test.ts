import { describe, it, expect } from 'vitest'
import { stepPasses, tourPasses, visibleSteps, type TourContext } from './step-gating'
import type { TourStep } from '../types/tour'
import { getTour } from '../data/tours'

function ctx(overrides: Partial<TourContext> = {}): TourContext {
  return {
    moduleEnabled: () => true,
    role: 'owner',
    jobHasOpenWork: null,
    ...overrides,
  }
}

function step(overrides: Partial<TourStep> = {}): TourStep {
  return { id: 's', anchor: null, placement: 'center', ...overrides }
}

describe('stepPasses', () => {
  it('passes a plain step with no gating', () => {
    expect(stepPasses(step(), ctx())).toBe(true)
  })

  it('drops a step whose module is off', () => {
    const s = step({ requiresModule: 'autonomy' })
    expect(stepPasses(s, ctx({ moduleEnabled: () => false }))).toBe(false)
  })

  it('keeps a step whose module is on', () => {
    const s = step({ requiresModule: 'autonomy' })
    expect(stepPasses(s, ctx({ moduleEnabled: () => true }))).toBe(true)
  })

  it('drops a role-gated step for a role not in the list', () => {
    const s = step({ requiresRole: ['owner', 'admin'] })
    expect(stepPasses(s, ctx({ role: 'member' }))).toBe(false)
  })

  it('keeps a role-gated step for a role in the list', () => {
    const s = step({ requiresRole: ['owner', 'admin'] })
    expect(stepPasses(s, ctx({ role: 'admin' }))).toBe(true)
  })

  it('drops a role-gated step when role is null (no session) rather than throwing', () => {
    const s = step({ requiresRole: ['owner'] })
    expect(() => stepPasses(s, ctx({ role: null }))).not.toThrow()
    expect(stepPasses(s, ctx({ role: null }))).toBe(false)
  })

  it('drops job-has-no-open-work when the job has open work', () => {
    const s = step({ precondition: 'job-has-no-open-work' })
    expect(stepPasses(s, ctx({ jobHasOpenWork: true }))).toBe(false)
  })

  it('keeps job-has-no-open-work when the job has no open work', () => {
    const s = step({ precondition: 'job-has-no-open-work' })
    expect(stepPasses(s, ctx({ jobHasOpenWork: false }))).toBe(true)
  })

  it('drops job-has-open-work when the job has no open work', () => {
    const s = step({ precondition: 'job-has-open-work' })
    expect(stepPasses(s, ctx({ jobHasOpenWork: false }))).toBe(false)
  })

  it('keeps a precondition step when jobHasOpenWork is unknown (null) — never silently guts the journey', () => {
    const fresh = step({ id: 'fresh', precondition: 'job-has-no-open-work' })
    const existing = step({ id: 'existing', precondition: 'job-has-open-work' })
    expect(stepPasses(fresh, ctx({ jobHasOpenWork: null }))).toBe(true)
    expect(stepPasses(existing, ctx({ jobHasOpenWork: null }))).toBe(true)
  })

  it('exactly one fork step passes once jobHasOpenWork is known', () => {
    const fresh = step({ id: 'fresh', precondition: 'job-has-no-open-work' })
    const existing = step({ id: 'existing', precondition: 'job-has-open-work' })
    const withWork = ctx({ jobHasOpenWork: true })
    expect([fresh, existing].filter((s) => stepPasses(s, withWork))).toHaveLength(1)
    expect(stepPasses(existing, withWork)).toBe(true)

    const withoutWork = ctx({ jobHasOpenWork: false })
    expect([fresh, existing].filter((s) => stepPasses(s, withoutWork))).toHaveLength(1)
    expect(stepPasses(fresh, withoutWork)).toBe(true)
  })
})

describe('visibleSteps', () => {
  it('is order-preserving', () => {
    const steps = [step({ id: 'a' }), step({ id: 'b', requiresModule: 'autonomy' }), step({ id: 'c' })]
    const result = visibleSteps(steps, ctx({ moduleEnabled: () => false }))
    expect(result.map((s) => s.id)).toEqual(['a', 'c'])
  })

  it('can return an empty array — the caller decides what to do about it', () => {
    const steps = [step({ requiresRole: ['owner'] })]
    expect(visibleSteps(steps, ctx({ role: 'member' }))).toEqual([])
  })
})

describe('whole-tour gates', () => {
  it('keeps Connect an Action unavailable to members even through a direct link', () => {
    const tour = getTour('connect-an-action')!
    expect(tourPasses(tour, ctx({ role: 'member' }))).toBe(false)
    expect(tourPasses(tour, ctx({ role: 'admin' }))).toBe(true)
  })
})
