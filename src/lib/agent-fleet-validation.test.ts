import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ forwardToDaemon: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/daemon-proxy', () => ({ forwardToDaemon: mocks.forwardToDaemon }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))

import { fetchToolAllowlist, unknownCustomActions, unknownFleetToolIds } from './agent-fleet-validation'

describe('Agent and Skill Connected Action validation', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.createServiceClient.mockReturnValue({ from: () => ({ select: () => ({ eq: () => ({ is: async () => ({ data: [{ id: 'send_update' }], error: null }) }) }) }) })
  })

  it('keeps active app-owned Actions valid when the daemon is offline, while rejecting unknown static tools', async () => {
    mocks.forwardToDaemon.mockRejectedValue(new Error('offline'))
    await expect(fetchToolAllowlist()).resolves.toBeNull()
    await expect(unknownCustomActions(['send_update', 'missing_action'])).resolves.toEqual(['missing_action'])
    await expect(unknownFleetToolIds(['send_update', 'create_task', 'missing_action'])).resolves.toEqual(['create_task', 'missing_action'])
  })

  it('fails closed for proposed Action grants when Supabase cannot confirm their current active state', async () => {
    mocks.createServiceClient.mockReturnValue({ from: () => ({ select: () => ({ eq: () => ({ is: async () => ({ data: null, error: { message: 'database unavailable' } }) }) }) }) })
    await expect(unknownCustomActions(['send_update'])).resolves.toEqual(['send_update'])
  })

  it('uses the daemon allowlist only for static tools and never grants an undeclared Action through it', async () => {
    mocks.forwardToDaemon.mockResolvedValue(new Response(JSON.stringify({ capabilities: { tools: ['create_task'] } }), { status: 200 }))
    await expect(unknownFleetToolIds(['send_update', 'create_task', 'missing_action'])).resolves.toEqual(['missing_action'])
  })
})
