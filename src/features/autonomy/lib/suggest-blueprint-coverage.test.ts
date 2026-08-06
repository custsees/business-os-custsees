import { describe, it, expect } from 'vitest'
import { shouldShowHireButton } from './suggest-blueprint-coverage'

describe('shouldShowHireButton', () => {
  it('hides for a member session (canEdit: false) regardless of status', () => {
    expect(shouldShowHireButton(false, undefined)).toBe(false)
    expect(shouldShowHireButton(false, 'unfulfilled')).toBe(false)
    expect(shouldShowHireButton(false, 'deployed')).toBe(false)
  })

  it('shows for an unfulfilled or planned blueprint when canEdit is true', () => {
    expect(shouldShowHireButton(true, 'unfulfilled')).toBe(true)
    expect(shouldShowHireButton(true, 'planned')).toBe(true)
    expect(shouldShowHireButton(true, undefined)).toBe(true)
  })

  it('hides once a blueprint already has a confirmed deployed link', () => {
    expect(shouldShowHireButton(true, 'deployed')).toBe(false)
  })
})
