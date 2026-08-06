import { describe, it, expect } from 'vitest'
import { slugifyBlueprintId, dedupeAgentId } from './hire'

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
