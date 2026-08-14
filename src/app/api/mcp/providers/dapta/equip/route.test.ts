import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUserRole: vi.fn(),
  createServiceClient: vi.fn(),
  equipAgentConnection: vi.fn(),
  getSafeConnection: vi.fn(),
  forwardToDaemon: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }))
vi.mock('@/lib/auth-utils', () => ({ getUserRole: mocks.getUserRole }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('@/lib/daemon-proxy', () => ({ forwardToDaemon: mocks.forwardToDaemon }))
vi.mock('@/lib/mcp-connections/repository', () => ({
  equipAgentConnection: mocks.equipAgentConnection,
  getSafeConnection: mocks.getSafeConnection,
}))

import { POST } from './route'

function req(body: unknown) {
  return new NextRequest('http://app.test/api/mcp/providers/dapta/equip', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

function authedClient(userId: string | null) {
  return { auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) } }
}

describe('POST /api/mcp/providers/dapta/equip', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.createServiceClient.mockReturnValue({})
    mocks.forwardToDaemon.mockResolvedValue({ ok: true })
    mocks.getSafeConnection.mockResolvedValue({ slug: 'dapta' })
  })

  it('rejects a member session before touching the repository', async () => {
    mocks.createClient.mockResolvedValue(authedClient('member-1'))
    mocks.getUserRole.mockResolvedValue('member')
    const response = await POST(req({ agentId: 'sales-agent', definitionVersion: 3 }))
    expect(response.status).toBe(403)
    expect(mocks.equipAgentConnection).not.toHaveBeenCalled()
  })

  it('rejects an invalid body', async () => {
    mocks.createClient.mockResolvedValue(authedClient('owner-1'))
    mocks.getUserRole.mockResolvedValue('owner')
    const response = await POST(req({ agentId: '' }))
    expect(response.status).toBe(400)
  })

  it('equips the agent and returns the refreshed safe connection', async () => {
    mocks.createClient.mockResolvedValue(authedClient('owner-1'))
    mocks.getUserRole.mockResolvedValue('owner')
    mocks.equipAgentConnection.mockResolvedValue({ slug: 'dapta', agentId: 'sales-agent', definitionVersion: 4 })
    const response = await POST(req({ agentId: 'sales-agent', definitionVersion: 3, memberExposureAcknowledged: false }))
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(mocks.equipAgentConnection).toHaveBeenCalledWith(expect.anything(), {
      agentId: 'sales-agent', slug: 'dapta', definitionVersion: 3, memberExposureAcknowledged: false,
    })
  })

  it('maps definition_conflict to 409', async () => {
    mocks.createClient.mockResolvedValue(authedClient('owner-1'))
    mocks.getUserRole.mockResolvedValue('owner')
    mocks.equipAgentConnection.mockRejectedValue(new Error('definition_conflict'))
    const response = await POST(req({ agentId: 'sales-agent', definitionVersion: 1 }))
    expect(response.status).toBe(409)
    const body = await response.json()
    expect(body.error).toBe('definition_conflict')
  })

  it('maps member_exposure_ack_required to 400', async () => {
    mocks.createClient.mockResolvedValue(authedClient('owner-1'))
    mocks.getUserRole.mockResolvedValue('owner')
    mocks.equipAgentConnection.mockRejectedValue(new Error('member_exposure_ack_required'))
    const response = await POST(req({ agentId: 'member-facing-agent', definitionVersion: 1 }))
    expect(response.status).toBe(400)
  })

  it('maps agent_not_found to 404', async () => {
    mocks.createClient.mockResolvedValue(authedClient('owner-1'))
    mocks.getUserRole.mockResolvedValue('owner')
    mocks.equipAgentConnection.mockRejectedValue(new Error('agent_not_found'))
    const response = await POST(req({ agentId: 'ghost', definitionVersion: 1 }))
    expect(response.status).toBe(404)
  })
})
