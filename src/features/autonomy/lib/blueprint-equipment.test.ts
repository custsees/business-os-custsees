import { describe, expect, it } from 'vitest'
import { evaluateDaptaEquipment } from './blueprint-equipment'

const requirement = { requiredPackIds: ['meetings', 'voice-overview'] as const }

describe('evaluateDaptaEquipment', () => {
  it('is not_connected when there is no snapshot at all (member session, unreachable)', () => {
    expect(evaluateDaptaEquipment(requirement, null)).toMatchObject({ state: 'not_connected', equippedAgentIds: [] })
  })

  it('is not_connected when the connection is inactive with no finer signal available', () => {
    const result = evaluateDaptaEquipment(requirement, { active: false, packIds: [], directAgentIds: [] })
    expect(result.state).toBe('not_connected')
  })

  it('is connected_needs_configure when owner/admin positively knows it is connected but never configured', () => {
    const result = evaluateDaptaEquipment(requirement, { active: false, connectedNotConfigured: true, packIds: [], directAgentIds: [] })
    expect(result.state).toBe('connected_needs_configure')
  })

  it('is connected_needs_configure when active but missing a required pack, and reports exactly the missing ones', () => {
    const result = evaluateDaptaEquipment(requirement, { active: true, packIds: ['meetings'], directAgentIds: [] })
    expect(result.state).toBe('connected_needs_configure')
    expect(result.missingRequiredPackIds).toEqual(['voice-overview'])
  })

  it('is configured_not_granted when every required pack is present but no agent is granted', () => {
    const result = evaluateDaptaEquipment(requirement, { active: true, packIds: ['meetings', 'voice-overview'], directAgentIds: [] })
    expect(result.state).toBe('configured_not_granted')
  })

  it('is equipped when configured and at least one agent is granted', () => {
    const result = evaluateDaptaEquipment(requirement, { active: true, packIds: ['meetings', 'voice-overview'], directAgentIds: ['deal-desk'] })
    expect(result.state).toBe('equipped')
    expect(result.equippedAgentIds).toEqual(['deal-desk'])
  })

  it('is needs_policy_review even when fully configured and granted, if drift flagged a review', () => {
    const result = evaluateDaptaEquipment(requirement, { active: true, packIds: ['meetings', 'voice-overview'], directAgentIds: ['deal-desk'], reviewRequired: true })
    expect(result.state).toBe('needs_policy_review')
  })

  it('optional packs never affect the state — only requiredPackIds are checked', () => {
    const result = evaluateDaptaEquipment(requirement, { active: true, packIds: ['meetings', 'voice-overview'], directAgentIds: ['deal-desk'] })
    expect(result.state).toBe('equipped')
  })
})
