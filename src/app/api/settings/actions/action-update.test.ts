import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({
  isOwnerOrAdmin: vi.fn(),
  createServiceClient: vi.fn(),
  getStoredAction: vi.fn(),
  toSafeActionDetail: vi.fn(),
  forwardToDaemon: vi.fn(),
}))

vi.mock('@/lib/role-auth', () => ({ isOwnerOrAdmin: mocks.isOwnerOrAdmin }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('@/lib/daemon-proxy', () => ({ forwardToDaemon: mocks.forwardToDaemon }))
vi.mock('@/lib/custom-actions/repository', () => ({ getStoredAction: mocks.getStoredAction, toSafeActionDetail: mocks.toSafeActionDetail }))

import { PATCH } from './[id]/route'

const stored = {
  id: 'send_update', name: 'Send update', description: 'Send an update.', provider: 'generic', method: 'POST',
  endpoint_ciphertext: 'ciphertext', endpoint_iv: 'iv', endpoint_tag: 'tag', secret_key_version: 1, endpoint_host: 'api.example.test', connection_revoked_at: null,
  request_template: { message: '{{message}}' }, query_template: {}, input_params: [{ name: 'message', label: 'Message', description: 'Body', type: 'text', required: true, sample: 'hello' }],
  is_active: true, activated_at: '2026-08-10T00:00:00.000Z', definition_version: 2, last_tested_version: 2, last_tested_at: '2026-08-10T00:00:00.000Z', last_test_ok: true, last_test_message: null,
  last_used_at: null, last_use_ok: null, origin_job_id: null, generated_skill_id: null, generated_cron_id: null,
}

function request(body: Record<string, unknown>) {
  return new NextRequest('http://app.test/api/settings/actions/send_update', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

describe('PATCH /api/settings/actions/:id', () => {
  const updates: Record<string, unknown>[] = []

  beforeEach(() => {
    vi.resetAllMocks()
    updates.length = 0
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    mocks.getStoredAction.mockResolvedValue(stored)
    mocks.toSafeActionDetail.mockReturnValue({ id: 'send_update', name: 'Updated name', state: 'ready' })
    mocks.createServiceClient.mockReturnValue({
      from: () => ({ update: (value: Record<string, unknown>) => { updates.push(value); return { eq: () => ({ select: () => ({ single: async () => ({ data: { ...stored, ...value }, error: null }) }) }) } } }),
    })
    mocks.forwardToDaemon.mockResolvedValue(NextResponse.json({ ok: true }))
  })

  it('keeps display-only edits active and tested while still signaling a daemon reload', async () => {
    const response = await PATCH(request({ expectedDefinitionVersion: 2, name: 'Updated name' }), { params: Promise.resolve({ id: 'send_update' }) })
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ testInvalidated: false, reloadPending: false })
    expect(updates).toEqual([{ name: 'Updated name' }])
    expect(mocks.forwardToDaemon).toHaveBeenCalledWith('/agents/reload', { method: 'POST' })
  })

  it('invalidates an execution definition, disables it, and reports reload pending honestly', async () => {
    mocks.forwardToDaemon.mockResolvedValue(null)
    const response = await PATCH(request({ expectedDefinitionVersion: 2, inputParams: stored.input_params }), { params: Promise.resolve({ id: 'send_update' }) })
    expect(response.status).toBe(207)
    expect(await response.json()).toMatchObject({ testInvalidated: true, reloadPending: true, cronPausePending: false })
    expect(updates[0]).toMatchObject({ definition_version: 3, is_active: false, last_tested_version: null, last_test_ok: null })
  })

  it('rejects a recognized Connection address in public display fields before a read or write', async () => {
    const secret = 'https://hooks.slack.com/services/T000/B000/secret'
    const response = await PATCH(request({ expectedDefinitionVersion: 2, description: secret }), { params: Promise.resolve({ id: 'send_update' }) })
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'recognized_connection_secret' })
    expect(mocks.getStoredAction).not.toHaveBeenCalled()
    expect(JSON.stringify(updates)).not.toContain(secret)
  })
})
