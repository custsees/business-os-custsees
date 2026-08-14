import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  isOwnerOrAdmin: vi.fn(),
  createServiceClient: vi.fn(),
  getAgentEquipment: vi.fn(),
  setAgentEquipment: vi.fn(),
  forwardToDaemon: vi.fn(),
}))

vi.mock('@/lib/role-auth', () => ({ isOwnerOrAdmin: mocks.isOwnerOrAdmin }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('@/lib/daemon-proxy', () => ({ forwardToDaemon: mocks.forwardToDaemon }))
vi.mock('@/lib/mcp-connections/repository', () => ({
  getAgentEquipment: mocks.getAgentEquipment,
  setAgentEquipment: mocks.setAgentEquipment,
}))

import { GET, PUT } from './route'

function params(id: string) {
  return { params: Promise.resolve({ id }) }
}
function putReq(body: unknown) {
  return new NextRequest('http://app.test/api/settings/agents/sales-agent/equipment', {
    method: 'PUT',
    body: JSON.stringify(body),
  })
}

describe('GET /api/settings/agents/[id]/equipment', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.createServiceClient.mockReturnValue({})
  })

  it('rejects a non-owner/admin session', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(false)
    const response = await GET(new NextRequest('http://app.test/x'), params('sales-agent'))
    expect(response.status).toBe(403)
    expect(mocks.getAgentEquipment).not.toHaveBeenCalled()
  })

  it('404s for an unknown agent', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    mocks.getAgentEquipment.mockResolvedValue(null)
    const response = await GET(new NextRequest('http://app.test/x'), params('ghost'))
    expect(response.status).toBe(404)
  })

  it('returns the equipment read model for a known agent', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    const equipment = { agentId: 'sales-agent', connections: [] }
    mocks.getAgentEquipment.mockResolvedValue(equipment)
    const response = await GET(new NextRequest('http://app.test/x'), params('sales-agent'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(equipment)
  })
})

describe('PUT /api/settings/agents/[id]/equipment', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.createServiceClient.mockReturnValue({})
    mocks.forwardToDaemon.mockResolvedValue({ ok: true })
  })

  it('rejects a non-owner/admin session before touching the repository', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(false)
    const response = await PUT(putReq({ connections: [{ slug: 'dapta', tools: null, definitionVersion: 1 }] }), params('sales-agent'))
    expect(response.status).toBe(403)
    expect(mocks.setAgentEquipment).not.toHaveBeenCalled()
  })

  it('rejects a body with neither connections nor revoke entries', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    const response = await PUT(putReq({}), params('sales-agent'))
    expect(response.status).toBe(400)
    expect(mocks.setAgentEquipment).not.toHaveBeenCalled()
  })

  it('rejects a malformed connections entry', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    const response = await PUT(putReq({ connections: [{ slug: 'dapta', tools: 'not-an-array', definitionVersion: 1 }] }), params('sales-agent'))
    expect(response.status).toBe(400)
  })

  it('saves a narrowed grant and an explicit revoke in one call', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    const equipment = { agentId: 'sales-agent', connections: [] }
    mocks.setAgentEquipment.mockResolvedValue(equipment)
    const response = await PUT(putReq({
      connections: [{ slug: 'dapta', tools: ['LIST_AGENTS'], definitionVersion: 3 }],
      revoke: [{ slug: 'stripe', definitionVersion: 1 }],
    }), params('sales-agent'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(equipment)
    expect(mocks.setAgentEquipment).toHaveBeenCalledWith(expect.anything(), {
      agentId: 'sales-agent',
      connections: [{ slug: 'dapta', tools: ['LIST_AGENTS'], definitionVersion: 3 }],
      revoke: [{ slug: 'stripe', definitionVersion: 1 }],
      memberExposureAcknowledged: false,
    })
    expect(mocks.forwardToDaemon).toHaveBeenCalledWith('/agents/reload', { method: 'POST' })
  })

  it('maps tool_not_enabled to 400', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    mocks.setAgentEquipment.mockRejectedValue(new Error('tool_not_enabled'))
    const response = await PUT(putReq({ connections: [{ slug: 'dapta', tools: ['FAKE_TOOL'], definitionVersion: 3 }] }), params('sales-agent'))
    expect(response.status).toBe(400)
  })

  it('maps definition_conflict to 409', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    mocks.setAgentEquipment.mockRejectedValue(new Error('definition_conflict'))
    const response = await PUT(putReq({ connections: [{ slug: 'dapta', tools: null, definitionVersion: 1 }] }), params('sales-agent'))
    expect(response.status).toBe(409)
  })

  it('maps member_exposure_ack_required to 400', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    mocks.setAgentEquipment.mockRejectedValue(new Error('member_exposure_ack_required'))
    const response = await PUT(putReq({ connections: [{ slug: 'dapta', tools: null, definitionVersion: 1 }] }), params('sales-agent'))
    expect(response.status).toBe(400)
  })
})
