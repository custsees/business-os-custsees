import { describe, expect, it } from 'vitest'
import { attachConnectedActionReferences } from './connected-action'
import type { SafeCustomActionDetail } from '@/features/custom-actions'

function action(overrides: Partial<SafeCustomActionDetail> = {}): SafeCustomActionDetail {
  return {
    id: 'send-update', name: 'Send update', description: '', provider: 'Slack', method: 'POST', inputParams: [],
    state: 'revoked', endpointConfigured: true, endpointHost: 'hooks.slack.test', isActive: false,
    activatedAt: '2026-08-10T00:00:00.000Z', definitionVersion: 1, lastTestedAt: null, lastTestOk: null,
    lastUsedAt: null, lastUseOk: null, directAgentIds: [], usedBySkills: [], originJobId: null,
    generatedSkillId: null, generatedCronId: 'weekly-update', ...overrides,
  }
}

describe('attachConnectedActionReferences', () => {
  it('maps a generated cron to safe, actionable lifecycle state only', () => {
    expect(attachConnectedActionReferences([{ id: 'weekly-update' }, { id: 'ordinary' }], [action()])).toEqual([
      { id: 'weekly-update', connectedAction: { id: 'send-update', name: 'Send update', state: 'revoked' } },
      { id: 'ordinary' },
    ])
  })
})
