import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({ isOwnerOrAdmin: vi.fn(), createServiceClient: vi.fn(), forwardToDaemon: vi.fn(), unknownFleetToolIds: vi.fn() }))
vi.mock('@/lib/role-auth', () => ({ isOwnerOrAdmin: mocks.isOwnerOrAdmin }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('@/lib/daemon-proxy', () => ({ forwardToDaemon: mocks.forwardToDaemon }))
vi.mock('@/lib/agent-fleet-validation', () => ({ unknownFleetToolIds: mocks.unknownFleetToolIds }))

import { POST } from './route'
import { PATCH } from './[id]/route'

describe('Skill Action-grant mutations', () => {
  const writes: Record<string, unknown>[] = []
  beforeEach(() => {
    vi.resetAllMocks(); writes.length = 0
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    mocks.unknownFleetToolIds.mockResolvedValue([])
    mocks.createServiceClient.mockReturnValue({ from: () => ({
      insert: async (value: Record<string, unknown>) => { writes.push(value); return { error: null } },
      update: (value: Record<string, unknown>) => {
        writes.push(value)
        return {
          eq: () => ({
            select: () => ({
              maybeSingle: async () => ({ data: { id: 'weekly-updates' }, error: null }),
            }),
          }),
        }
      },
    }) })
    mocks.forwardToDaemon.mockResolvedValue(NextResponse.json({ ok: true }))
  })

  it('validates a Connected Action grant, persists it separately from static tools, and tells callers when reload is pending', async () => {
    mocks.forwardToDaemon.mockResolvedValue(null)
    const response = await POST(new Request('http://app.test/api/settings/skills', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'weekly-updates', name: 'Weekly updates', tools: ['send_update'] }) }))
    expect(response.status).toBe(207)
    expect(await response.json()).toEqual({ ok: true, reloadPending: true })
    expect(mocks.unknownFleetToolIds).toHaveBeenCalledWith(['send_update'])
    expect(writes[0]).toMatchObject({ tools: ['send_update'], is_active: true })
  })

  it('does not persist an unknown Action-like tool and does not signal reload', async () => {
    mocks.unknownFleetToolIds.mockResolvedValue(['missing_action'])
    const response = await POST(new Request('http://app.test/api/settings/skills', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'weekly-updates', name: 'Weekly updates', tools: ['missing_action'] }) }))
    expect(response.status).toBe(400)
    expect(writes).toEqual([])
    expect(mocks.forwardToDaemon).not.toHaveBeenCalled()
  })

  it('reloads after an Action-grant edit and reports the pending state without claiming runtime availability', async () => {
    mocks.forwardToDaemon.mockResolvedValue(null)
    const response = await PATCH(new NextRequest('http://app.test/api/settings/skills/weekly-updates', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tools: ['send_update'] }) }), { params: Promise.resolve({ id: 'weekly-updates' }) })
    expect(response.status).toBe(207)
    expect(await response.json()).toEqual({ ok: true, reloadPending: true })
    expect(writes[0]).toMatchObject({ tools: ['send_update'] })
  })
})
