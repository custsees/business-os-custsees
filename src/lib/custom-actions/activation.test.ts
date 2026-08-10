import { describe, expect, it } from 'vitest'
import { activateActionBundle } from './activation'

function service(result: { data?: unknown; error?: { message: string } | null }) {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = []
  return {
    calls,
    from: () => ({ select: () => ({ in: async () => ({ data: [], error: null }) }) }),
    rpc: async (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args })
      return { data: result.data ?? null, error: result.error ?? null }
    },
  }
}

const request = {
  definitionVersion: 2,
  idempotencyKey: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65',
  directAgentIds: ['operator'],
  memberExposureAcknowledged: false,
  generatedSkill: {
    id: 'send-update-skill', name: 'Send update', description: 'Approved update delivery', category: 'ops', prompt: 'Use the reviewed Action.',
    staticToolIds: ['query_tasks'], equipAgentIds: ['operator'],
  },
  originJobId: 'weekly-summary',
  originCatalog: 'business' as const,
}

describe('activateActionBundle', () => {
  it('passes only the reviewed, database-owned bundle plan to the restricted RPC', async () => {
    const db = service({ data: { actionId: 'send_update', active: true, skillId: 'send-update-skill', agentIds: ['operator'], jobEvidenceLinked: true } })
    await expect(activateActionBundle(db, 'send_update', request)).resolves.toMatchObject({ active: true, skillId: 'send-update-skill', jobEvidenceLinked: true })
    expect(db.calls).toEqual([expect.objectContaining({
      fn: 'activate_daemon_custom_action_bundle',
      args: expect.objectContaining({ p_action_id: 'send_update', p_direct_agent_ids: ['operator'], p_origin_job_id: 'weekly-summary', p_idempotency_key: request.idempotencyKey }),
    })])
    expect(JSON.stringify(db.calls)).not.toMatch(/endpoint|payload|template|secret/i)
  })

  it('keeps an idempotency conflict distinct from a generic activation failure', async () => {
    const db = service({ error: { message: 'activation_idempotency_conflict' } })
    await expect(activateActionBundle(db, 'send_update', request)).rejects.toThrow('activation_idempotency_conflict')
  })

  it('requires a new acknowledgement when the current effective grant exposes members', async () => {
    // The RPC checks `agent_fleet_config.visible_to_roles` at activation time,
    // rather than trusting a stale review snapshot from the browser.
    const db = service({ error: { message: 'member_exposure_ack_required' } })
    await expect(activateActionBundle(db, 'send_update', request)).rejects.toThrow('member_exposure_ack_required')
    expect(db.calls[0]?.args).toMatchObject({ p_member_exposure_acknowledged: false })
  })

  it('passes a renewed member-exposure acknowledgement only as the reviewed boolean', async () => {
    const db = service({ data: { actionId: 'send_update', active: true, skillId: null, agentIds: ['operator'], jobEvidenceLinked: false } })
    await expect(activateActionBundle(db, 'send_update', { ...request, memberExposureAcknowledged: true })).resolves.toMatchObject({ active: true })
    expect(db.calls[0]?.args).toMatchObject({ p_member_exposure_acknowledged: true })
    expect(JSON.stringify(db.calls[0]?.args)).not.toMatch(/visible_to_roles|member.*role/i)
  })
})
