import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

vi.hoisted(() => {
  process.env.OPENCLAW_GATEWAY_TOKEN = 'deck-test-token'
})

const mocks = vi.hoisted(() => ({
  requireDeckUser: vi.fn(),
  createServiceClient: vi.fn(),
  listSafeActions: vi.fn(),
  listSafeMcpConnectionsForDeck: vi.fn(),
}))

vi.mock('@/lib/deck-auth', () => ({ requireDeckUser: mocks.requireDeckUser }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('@/lib/custom-actions/repository', () => ({ listSafeActions: mocks.listSafeActions }))
vi.mock('@/lib/mcp-connections/deck-projection', () => ({ listSafeMcpConnectionsForDeck: mocks.listSafeMcpConnectionsForDeck }))

import { GET } from './route'

const safeAction = {
  id: 'send_update', name: 'Send update', description: 'Approved update', provider: 'slack', method: 'POST', inputParams: [],
  state: 'active', endpointConfigured: true, endpointHost: 'hooks.slack.com', isActive: true, activatedAt: null,
  definitionVersion: 1, lastTestedAt: null, lastTestOk: true, lastUsedAt: null, lastUseOk: null,
  directAgentIds: ['operator'], usedBySkills: [], originJobId: null, generatedSkillId: null, generatedCronId: null,
}

function serviceClient() {
  return {
    from(table: string) {
      if (table === 'conversations') return { select: () => ({ gte: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }) }) }
      if (table === 'tasks') return { select: () => ({ not: () => ({ gte: () => ({ limit: async () => ({ data: [], error: null }) }) }) }) }
      throw new Error(`unexpected table: ${table}`)
    },
  }
}

describe('GET /api/deck/overview', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.createServiceClient.mockReturnValue(serviceClient())
    mocks.listSafeActions.mockResolvedValue([safeAction])
    mocks.listSafeMcpConnectionsForDeck.mockResolvedValue([])
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      scannedAt: '2026-08-10T00:00:00.000Z', transcriptsAvailable: true, skills: [], agents: [], crons: [], sessions: [], toolUsage: [],
      customActions: [{ id: 'send_update', name: 'Send update', description: 'Approved update', provider: 'slack', state: 'active', isActive: true, directAgentIds: ['operator'], usedBySkills: [], originJobId: null, generatedSkillId: null, generatedCronId: null, invocations: 4, lastUsedAt: null, lastUseOk: null }],
    }))))
  })

  it('rejects an unauthenticated request before any Deck or Action data is read', async () => {
    mocks.requireDeckUser.mockResolvedValue({ user: null, error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) })
    const response = await GET(new NextRequest('http://app.test/api/deck/overview'))
    expect(response.status).toBe(401)
    expect(mocks.createServiceClient).not.toHaveBeenCalled()
    expect(mocks.listSafeActions).not.toHaveBeenCalled()
  })

  it('does not let the daemon bearer token bypass the owner/admin session gate', async () => {
    mocks.requireDeckUser.mockResolvedValue({ user: null, error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) })
    const response = await GET(new NextRequest('http://app.test/api/deck/overview', { headers: { authorization: 'Bearer deck-test-token' } }))
    expect(response.status).toBe(403)
  })

  it('projects only safe Action data for an authorized Deck viewer', async () => {
    mocks.requireDeckUser.mockResolvedValue({ user: { id: 'owner' }, error: null })
    const response = await GET(new NextRequest('http://app.test/api/deck/overview'))
    const payload = await response.json()
    expect(response.status).toBe(200)
    expect(payload.inventory.customActions[0]).toEqual(expect.objectContaining({ id: 'send_update', invocations: 4, provider: 'slack' }))
    expect(JSON.stringify(payload)).not.toMatch(/endpoint|payload|template|secret/i)
  })

  it('merges the safe MCP connection projection into inventory.mcpConnections', async () => {
    mocks.requireDeckUser.mockResolvedValue({ user: { id: 'owner' }, error: null })
    mocks.listSafeMcpConnectionsForDeck.mockResolvedValue([
      { id: 'dapta', provider: 'dapta', displayName: 'Dapta', state: 'active', packIds: ['guidance'], allowedTools: [], directAgentIds: ['sales-agent'], usedBySkills: [] },
    ])
    const response = await GET(new NextRequest('http://app.test/api/deck/overview'))
    const payload = await response.json()
    expect(payload.inventory.mcpConnections).toEqual([
      { id: 'dapta', provider: 'dapta', displayName: 'Dapta', state: 'active', packIds: ['guidance'], allowedTools: [], directAgentIds: ['sales-agent'], usedBySkills: [] },
    ])
  })

  it('still surfaces mcpConnections when the daemon is offline and there are no safe Actions either', async () => {
    mocks.requireDeckUser.mockResolvedValue({ user: { id: 'owner' }, error: null })
    mocks.listSafeActions.mockResolvedValue([])
    mocks.listSafeMcpConnectionsForDeck.mockResolvedValue([
      { id: 'dapta', provider: 'dapta', displayName: 'Dapta', state: 'active', packIds: [], allowedTools: [], directAgentIds: [], usedBySkills: [] },
    ])
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('daemon unreachable')))
    const response = await GET(new NextRequest('http://app.test/api/deck/overview'))
    const payload = await response.json()
    expect(payload.inventory).not.toBeNull()
    expect(payload.inventory.mcpConnections).toHaveLength(1)
  })
})
