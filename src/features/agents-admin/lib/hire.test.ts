import { describe, it, expect } from 'vitest'
import { slugifyBlueprintId, dedupeAgentId, isDiscardableDraft } from './hire'

describe('slugifyBlueprintId', () => {
  it('passes through an already-valid blueprint id unchanged', () => {
    expect(slugifyBlueprintId('billing-manager')).toBe('billing-manager')
  })

  it('lowercases and collapses invalid characters defensively', () => {
    expect(slugifyBlueprintId('Billing_Manager!!')).toBe('billing-manager')
  })

  it('trims leading/trailing separators produced by stripping', () => {
    expect(slugifyBlueprintId('__leading-and-trailing__')).toBe('leading-and-trailing')
  })
})

describe('dedupeAgentId', () => {
  it('returns the base id when it is free', () => {
    expect(dedupeAgentId('billing-manager', new Set())).toBe('billing-manager')
  })

  it('appends -2 when the base id is taken', () => {
    expect(dedupeAgentId('billing-manager', new Set(['billing-manager']))).toBe('billing-manager-2')
  })

  it('keeps incrementing past multiple collisions', () => {
    const existing = new Set(['billing-manager', 'billing-manager-2', 'billing-manager-3'])
    expect(dedupeAgentId('billing-manager', existing)).toBe('billing-manager-4')
  })

  it('does not collide with an unrelated id that merely starts with the base', () => {
    // "billing-manager-2-legacy" existing must not be mistaken for "-2" itself
    const existing = new Set(['billing-manager', 'billing-manager-2-legacy'])
    expect(dedupeAgentId('billing-manager', existing)).toBe('billing-manager-2')
  })
})

describe('isDiscardableDraft', () => {
  const draft = { isActive: false, isDefault: false, blueprintIds: ['billing-manager'] }

  it('allows a never-activated hire draft', () => {
    expect(isDiscardableDraft(draft)).toBe(true)
  })

  it('refuses an active agent, even one built from a blueprint', () => {
    expect(isDiscardableDraft({ ...draft, isActive: true })).toBe(false)
  })

  it('refuses the default agent unconditionally', () => {
    expect(isDiscardableDraft({ ...draft, isDefault: true })).toBe(false)
  })

  it('refuses a row with no declared blueprint (never a hire draft)', () => {
    expect(isDiscardableDraft({ ...draft, blueprintIds: [] })).toBe(false)
    expect(isDiscardableDraft({ ...draft, blueprintIds: null })).toBe(false)
  })

  it('documents a known false positive: a real agent soft-deleted while still carrying blueprint_ids looks identical to a draft', () => {
    // is_active: false + a declared blueprint is exactly what the existing
    // (non-hard) DELETE already produces for any real, previously-live agent
    // built from a blueprint. The predicate alone can't distinguish that
    // from a genuine never-activated hire draft — the DELETE route layers a
    // chat_sessions check on top of this predicate specifically because of
    // this gap. Recorded here so the predicate itself is never mistaken for
    // a complete safety check in isolation.
    const disabledRealAgent = { isActive: false, isDefault: false, blueprintIds: ['billing-manager'] }
    expect(isDiscardableDraft(disabledRealAgent)).toBe(true)
  })
})
