import { describe, expect, it } from 'vitest'
import { getCustomActionDependencies, hardDeleteBlockers } from './dependencies'

const action = {
  id: 'send_update', name: 'Send update', description: 'Send it', provider: 'slack', method: 'POST',
  endpoint_ciphertext: null, endpoint_iv: null, endpoint_tag: null, secret_key_version: 1, endpoint_host: null,
  connection_revoked_at: null, request_template: {}, query_template: {}, input_params: [], is_active: false,
  activated_at: null, definition_version: 1, last_tested_version: null, last_tested_at: null, last_test_ok: null,
  last_test_message: null, last_used_at: null, last_use_ok: null, origin_job_id: null, generated_skill_id: null,
  generated_cron_id: 'weekly-update',
}

function mockDb() {
  return {
    from(table: string) {
      if (table === 'daemon_custom_actions') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: action, error: null }) }) }) }
      if (table === 'agent_fleet_config') return { select: async () => ({ data: [{ id: 'operator', custom_action_ids: ['send_update'] }, { id: 'other', custom_action_ids: [] }] }) }
      if (table === 'daemon_skills') return { select: async () => ({ data: [{ id: 'updates', tools: ['send_update'], is_active: true }] }) }
      if (table === 'autonomy_job_state') return { select: () => ({ eq: () => ({ eq: async () => ({ data: [{ job_id: 'weekly-summary' }] }) }) }) }
      throw new Error(`unexpected table ${table}`)
    },
  }
}

describe('Connected Action dependencies', () => {
  it('reports references without mutating them', async () => {
    await expect(getCustomActionDependencies(mockDb(), 'send_update')).resolves.toEqual({
      directAgentIds: ['operator'], skillIds: ['updates'], activeSkillIds: ['updates'], generatedCronId: 'weekly-update', autonomyJobIds: ['weekly-summary'],
    })
  })

  it('blocks hard deletion for every retained relationship', () => {
    expect(hardDeleteBlockers({ directAgentIds: ['operator'], skillIds: ['updates'], activeSkillIds: ['updates'], generatedCronId: 'weekly-update', autonomyJobIds: ['weekly-summary'] }))
      .toEqual(['agent_grants', 'skill_grants', 'generated_cron', 'autonomy_evidence'])
  })
})
