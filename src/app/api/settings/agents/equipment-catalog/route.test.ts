import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  isOwnerOrAdmin: vi.fn(),
  createServiceClient: vi.fn(),
  getEquipmentCatalog: vi.fn(),
}))

vi.mock('@/lib/role-auth', () => ({ isOwnerOrAdmin: mocks.isOwnerOrAdmin }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('@/lib/mcp-connections/repository', () => ({ getEquipmentCatalog: mocks.getEquipmentCatalog }))

import { GET } from './route'

describe('GET /api/settings/agents/equipment-catalog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.createServiceClient.mockReturnValue({})
  })

  it('rejects a non-owner/admin session', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(false)
    const response = await GET()
    expect(response.status).toBe(403)
    expect(mocks.getEquipmentCatalog).not.toHaveBeenCalled()
  })

  it('returns the connection catalog for an owner/admin session', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    const connections = [{ slug: 'dapta', isGranted: false }]
    mocks.getEquipmentCatalog.mockResolvedValue(connections)
    const response = await GET()
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ connections })
  })
})
