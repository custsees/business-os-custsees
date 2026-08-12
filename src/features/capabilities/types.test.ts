import { describe, expect, it } from 'vitest'
import {
  CAPABILITIES_TABS,
  DEFAULT_CAPABILITIES_TAB,
  PRIMARY_CAPABILITIES_TABS,
  SECONDARY_CAPABILITIES_TABS,
} from './types'

describe('Capabilities navigation groups', () => {
  it('keeps the approved primary journey in order', () => {
    expect(PRIMARY_CAPABILITIES_TABS).toEqual(['automations', 'agents', 'skills'])
    expect(DEFAULT_CAPABILITIES_TAB).toBe('automations')
  })

  it('keeps setup and access separate in their established order', () => {
    expect(SECONDARY_CAPABILITIES_TABS).toEqual(['integrations', 'mcp', 'credentials'])
  })

  it('keeps every existing tab in the complete validation union exactly once', () => {
    expect(CAPABILITIES_TABS).toEqual([
      'automations', 'agents', 'skills', 'integrations', 'mcp', 'credentials',
    ])
    expect(new Set(CAPABILITIES_TABS).size).toBe(CAPABILITIES_TABS.length)
  })
})
