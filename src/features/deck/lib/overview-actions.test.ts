import { describe, expect, it } from 'vitest'
import { mergeSafeActionsIntoDeck } from './overview-actions'
import type { DeckInventory } from '../types'
import type { SafeCustomActionDetail } from '@/features/custom-actions'

const action: SafeCustomActionDetail = {
  id: 'send_update', name: 'Send update', description: 'Approved update', provider: 'slack', method: 'POST', inputParams: [],
  state: 'revoked', endpointConfigured: true, endpointHost: 'hooks.slack.com', isActive: false, activatedAt: null,
  definitionVersion: 2, lastTestedAt: null, lastTestOk: null, lastUsedAt: '2026-08-10T00:00:00.000Z', lastUseOk: false,
  directAgentIds: ['operator'], usedBySkills: ['updates'], originJobId: 'weekly-summary', generatedSkillId: 'updates', generatedCronId: 'weekly-summary',
}

const inventory: DeckInventory = {
  scannedAt: '2026-08-10T00:00:00.000Z', transcriptsAvailable: true, skills: [], agents: [], crons: [], sessions: [], toolUsage: [],
  customActions: [{ ...action, invocations: 6 }],
}

describe('mergeSafeActionsIntoDeck', () => {
  it('overlays lifecycle/provenance onto daemon usage without protected fields', () => {
    const result = mergeSafeActionsIntoDeck(inventory, [action])
    expect(result?.customActions).toEqual([expect.objectContaining({ id: 'send_update', state: 'revoked', invocations: 6, originJobId: 'weekly-summary', lastUseOk: false })])
    expect(JSON.stringify(result)).not.toMatch(/endpoint|payload|template|secret/i)
  })

  it('retains safe lifecycle inventory during daemon offline operation', () => {
    const result = mergeSafeActionsIntoDeck(null, [action], '2026-08-10T01:00:00.000Z')
    expect(result).toEqual(expect.objectContaining({ scannedAt: '2026-08-10T01:00:00.000Z', transcriptsAvailable: false }))
    expect(result?.customActions[0]).toEqual(expect.objectContaining({ id: 'send_update', invocations: 0, state: 'revoked' }))
  })
})
