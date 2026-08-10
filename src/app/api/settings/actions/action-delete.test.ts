import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({
  isOwnerOrAdmin: vi.fn(), createServiceClient: vi.fn(), forwardToDaemon: vi.fn(), getStoredAction: vi.fn(), getSafeAction: vi.fn(), toSafeActionDetail: vi.fn(), getCustomActionDependencies: vi.fn(), hardDeleteBlockers: vi.fn(),
}))

vi.mock('@/lib/role-auth', () => ({ isOwnerOrAdmin: mocks.isOwnerOrAdmin }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('@/lib/daemon-proxy', () => ({ forwardToDaemon: mocks.forwardToDaemon }))
vi.mock('@/lib/custom-actions/repository', () => ({ getStoredAction: mocks.getStoredAction, getSafeAction: mocks.getSafeAction, toSafeActionDetail: mocks.toSafeActionDetail }))
vi.mock('@/lib/custom-actions/dependencies', () => ({ getCustomActionDependencies: mocks.getCustomActionDependencies, hardDeleteBlockers: mocks.hardDeleteBlockers }))

import { DELETE } from './[id]/route'
import { POST as revoke } from './[id]/revoke/route'

const stored = { id: 'send_update', definition_version: 2, generated_cron_id: 'action-send_update', activated_at: null, is_active: true }
const safe = { id: 'send_update', state: 'disabled' }

describe('Connected Action disable, revoke, and deletion boundaries', () => {
  const updates: Record<string, unknown>[] = []
  const deletes: string[] = []

  beforeEach(() => {
    vi.resetAllMocks()
    updates.length = 0; deletes.length = 0
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    mocks.getStoredAction.mockResolvedValue(stored)
    mocks.getSafeAction.mockResolvedValue(safe)
    mocks.toSafeActionDetail.mockReturnValue(safe)
    mocks.getCustomActionDependencies.mockResolvedValue({ directAgentIds: [], skillIds: [], activeSkillIds: [], generatedCronId: null, autonomyJobIds: [] })
    mocks.hardDeleteBlockers.mockReturnValue([])
    mocks.createServiceClient.mockReturnValue({
      from: () => ({
        update: (value: Record<string, unknown>) => {
          updates.push(value)
          return { eq: () => ({ select: () => ({ single: async () => ({ data: { ...stored, ...value }, error: null }) }) }) }
        },
        delete: () => ({
          eq: async (id: string) => {
            deletes.push(id)
            return { error: null }
          },
        }),
      }),
    })
    mocks.forwardToDaemon.mockResolvedValue(NextResponse.json({ ok: true }))
  })

  it('soft-disables first, preserves dependency evidence, and reports pause/reload work that remains pending', async () => {
    mocks.forwardToDaemon.mockReset().mockResolvedValue(null)
    const response = await DELETE(new NextRequest('http://app.test/api/settings/actions/send_update', { method: 'DELETE' }), { params: Promise.resolve({ id: 'send_update' }) })
    expect(response.status).toBe(207)
    expect(await response.json()).toMatchObject({ ok: true, reloadPending: true, cronPausePending: true })
    expect(updates).toEqual([{ is_active: false }])
    expect(mocks.forwardToDaemon).toHaveBeenCalledWith('/schedule/action-send_update/pause', { method: 'POST' })
    expect(mocks.forwardToDaemon).toHaveBeenCalledWith('/agents/reload', { method: 'POST' })
  })

  it('never hard-deletes an Action while agent, Skill, cron, or Autonomy references exist', async () => {
    mocks.getCustomActionDependencies.mockResolvedValue({ directAgentIds: ['operator'], skillIds: ['updates'], activeSkillIds: ['updates'], generatedCronId: 'action-send_update', autonomyJobIds: ['weekly-summary'] })
    mocks.hardDeleteBlockers.mockReturnValue(['agent_grants', 'skill_grants', 'generated_cron', 'autonomy_evidence'])
    const response = await DELETE(new NextRequest('http://app.test/api/settings/actions/send_update?hard=true', { method: 'DELETE' }), { params: Promise.resolve({ id: 'send_update' }) })
    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({ error: 'hard_delete_blocked', blockers: expect.arrayContaining(['agent_grants', 'skill_grants', 'generated_cron', 'autonomy_evidence']) })
    expect(deletes).toEqual([])
    expect(mocks.forwardToDaemon).not.toHaveBeenCalled()
  })

  it('revokes the encrypted Connection app-first, so effects fail closed even if daemon pause/reload are unavailable', async () => {
    mocks.forwardToDaemon.mockReset().mockResolvedValue(null)
    const response = await revoke(new NextRequest('http://app.test/api/settings/actions/send_update/revoke', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ expectedDefinitionVersion: 2 }) }), { params: Promise.resolve({ id: 'send_update' }) })
    expect(response.status).toBe(207)
    expect(await response.json()).toMatchObject({ ok: true, reloadPending: true, cronPausePending: true, stages: { database: 'complete', cronPause: 'pending', reload: 'pending' } })
    expect(updates[0]).toMatchObject({ is_active: false, endpoint_ciphertext: null, endpoint_iv: null, endpoint_tag: null, endpoint_host: null, definition_version: 3 })
  })
})
