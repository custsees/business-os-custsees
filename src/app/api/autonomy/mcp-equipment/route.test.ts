import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  createServiceClient: vi.fn(),
  getUserRole: vi.fn(),
  listSafeMcpConnectionsForDeck: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('@/lib/auth-utils', () => ({ getUserRole: mocks.getUserRole }))
vi.mock('@/lib/mcp-connections/deck-projection', () => ({ listSafeMcpConnectionsForDeck: mocks.listSafeMcpConnectionsForDeck }))

import { GET } from './route'

function authedClient(userId: string | null) {
  return { auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) } }
}

describe('GET /api/autonomy/mcp-equipment', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.createServiceClient.mockReturnValue({})
    mocks.listSafeMcpConnectionsForDeck.mockResolvedValue([])
  })

  it('rejects an unauthenticated request', async () => {
    mocks.createClient.mockResolvedValue(authedClient(null))
    const response = await GET()
    expect(response.status).toBe(401)
    expect(mocks.listSafeMcpConnectionsForDeck).not.toHaveBeenCalled()
  })

  it('rejects a session with no resolvable role', async () => {
    mocks.createClient.mockResolvedValue(authedClient('ghost'))
    mocks.getUserRole.mockResolvedValue(null)
    const response = await GET()
    expect(response.status).toBe(401)
  })

  it('passes the caller role through to the projection so a member gets the filtered view', async () => {
    mocks.createClient.mockResolvedValue(authedClient('member-1'))
    mocks.getUserRole.mockResolvedValue('member')
    await GET()
    expect(mocks.listSafeMcpConnectionsForDeck).toHaveBeenCalledWith(expect.anything(), { visibleToRole: 'member' })
  })

  it('an owner session gets the unfiltered view', async () => {
    mocks.createClient.mockResolvedValue(authedClient('owner-1'))
    mocks.getUserRole.mockResolvedValue('owner')
    const connections = [{ id: 'dapta', provider: 'dapta', displayName: 'Dapta', state: 'active', packIds: [], allowedTools: [], directAgentIds: ['a1'], usedBySkills: [] }]
    mocks.listSafeMcpConnectionsForDeck.mockResolvedValue(connections)
    const response = await GET()
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.connections).toEqual(connections)
    expect(mocks.listSafeMcpConnectionsForDeck).toHaveBeenCalledWith(expect.anything(), { visibleToRole: 'owner' })
  })
})
