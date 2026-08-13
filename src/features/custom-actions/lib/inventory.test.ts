import { describe, expect, it } from 'vitest'
import { actionRecoveryKey, filterActionInventory } from './inventory'
import type { SafeCustomActionDetail } from '../types'

function action(overrides: Partial<SafeCustomActionDetail>): SafeCustomActionDetail {
  return {
    id: 'id', name: 'Action', description: '', provider: 'slack', method: 'POST', inputParams: [], state: 'active', endpointConfigured: true, endpointHost: 'hooks.slack.com', isActive: true, activatedAt: null, definitionVersion: 1, lastTestedAt: null, lastTestOk: null, lastUsedAt: null, lastUseOk: null, directAgentIds: [], usedBySkills: [], originJobId: null, generatedSkillId: null, generatedCronId: null,
    ...overrides,
  }
}

describe('Connected Action inventory', () => {
  it('searches safe metadata and prioritizes recoverable states', () => {
    const result = filterActionInventory([
      action({ id: 'active', name: 'Daily update' }),
      action({ id: 'failed', name: 'Leadership update', state: 'test_failed', isActive: false }),
    ], 'update', 'all')
    expect(result.map((item) => item.id)).toEqual(['failed', 'active'])
    expect(filterActionInventory(result, 'leadership', 'test_failed').map((item) => item.id)).toEqual(['failed'])
  })

  it('maps recovery guidance without exposing execution data', () => {
    expect(actionRecoveryKey(action({ state: 'revoked', endpointConfigured: false }))).toBe('reconnect')
    expect(actionRecoveryKey(action({ state: 'test_failed', isActive: false }))).toBe('retest')
    expect(actionRecoveryKey(action({ state: 'offline', isActive: false }))).toBe('wait')
    expect(actionRecoveryKey(action({ state: 'active' }))).toBeNull()
  })
})
