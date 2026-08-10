import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getUserRole: vi.fn(),
  allowedAgentIds: vi.fn(),
  loadFleetAccessInfo: vi.fn(),
}))

vi.mock('@/lib/auth-utils', () => ({ getUserRole: mocks.getUserRole }))
vi.mock('@/lib/agent-access', () => ({ allowedAgentIds: mocks.allowedAgentIds, loadFleetAccessInfo: mocks.loadFleetAccessInfo }))

import { authorizeCustomActionInvocation } from './authorization'

function service(agent: Record<string, unknown> | null, skills: Record<string, unknown>[] = []) {
  return {
    from(table: string) {
      if (table === 'agent_fleet_config') return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: agent }) }) }),
      }
      if (table === 'daemon_skills') return {
        select: () => ({ in: async () => ({ data: skills }) }),
      }
      throw new Error(`unexpected table ${table}`)
    },
  }
}

const user = { kind: 'user' as const, userId: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65' }

describe('authorizeCustomActionInvocation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getUserRole.mockResolvedValue('owner')
    mocks.loadFleetAccessInfo.mockResolvedValue([])
    mocks.allowedAgentIds.mockReturnValue('all')
  })

  it('requires an active Agent and a direct or active-equipped Skill grant; unrestricted static tools do not matter', async () => {
    const noGrant = await authorizeCustomActionInvocation(service({ id: 'operator', is_active: true, custom_action_ids: null, skills: null }), 'send_update', 'operator', user)
    const direct = await authorizeCustomActionInvocation(service({ id: 'operator', is_active: true, custom_action_ids: ['send_update'], skills: null, tools: null }), 'send_update', 'operator', user)
    const inactive = await authorizeCustomActionInvocation(service({ id: 'operator', is_active: false, custom_action_ids: ['send_update'], skills: null }), 'send_update', 'operator', user)
    expect(noGrant).toBe('action_not_granted')
    expect(direct).toBeNull()
    expect(inactive).toBe('agent_inactive')
  })

  it('accepts an active equipped Skill grant, rejects inactive Skill drift, and unions it with a direct grant', async () => {
    const agent = { id: 'operator', is_active: true, custom_action_ids: [], skills: ['updates'] }
    await expect(authorizeCustomActionInvocation(service(agent, [{ is_active: true, tools: ['send_update'] }]), 'send_update', 'operator', user)).resolves.toBeNull()
    await expect(authorizeCustomActionInvocation(service(agent, [{ is_active: false, tools: ['send_update'] }]), 'send_update', 'operator', user)).resolves.toBe('action_not_granted')
    await expect(authorizeCustomActionInvocation(service({ ...agent, custom_action_ids: ['send_update'] }, [{ is_active: false, tools: ['send_update'] }]), 'send_update', 'operator', user)).resolves.toBeNull()
  })

  it('rechecks the initiating user’s current role and Agent audience immediately before execution', async () => {
    const agent = { id: 'operator', is_active: true, custom_action_ids: ['send_update'], skills: null }
    mocks.getUserRole.mockResolvedValue(null)
    await expect(authorizeCustomActionInvocation(service(agent), 'send_update', 'operator', user)).resolves.toBe('actor_not_allowed')

    mocks.getUserRole.mockResolvedValue('member')
    mocks.allowedAgentIds.mockReturnValue(['other-agent'])
    await expect(authorizeCustomActionInvocation(service(agent), 'send_update', 'operator', user)).resolves.toBe('actor_not_allowed')

    mocks.allowedAgentIds.mockReturnValue(['operator'])
    await expect(authorizeCustomActionInvocation(service(agent), 'send_update', 'operator', user)).resolves.toBeNull()
  })

  it('allows trusted channel and scheduler actors only through the same live grant check', async () => {
    const agent = { id: 'operator', is_active: true, custom_action_ids: ['send_update'], skills: null }
    await expect(authorizeCustomActionInvocation(service(agent), 'send_update', 'operator', { kind: 'channel', channel: 'telegram' })).resolves.toBeNull()
    await expect(authorizeCustomActionInvocation(service(agent), 'send_update', 'operator', { kind: 'system', reason: 'cron' })).resolves.toBeNull()
    expect(mocks.getUserRole).not.toHaveBeenCalled()
  })
})
