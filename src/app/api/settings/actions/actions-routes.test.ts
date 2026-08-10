import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  isOwnerOrAdmin: vi.fn(),
  createServiceClient: vi.fn(),
  createClient: vi.fn(),
  forwardToDaemon: vi.fn(),
  listSafeActions: vi.fn(),
  getSafeAction: vi.fn(),
  executeSetupTest: vi.fn(),
}))

vi.mock('@/lib/role-auth', () => ({ isOwnerOrAdmin: mocks.isOwnerOrAdmin }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }))
vi.mock('@/lib/daemon-proxy', () => ({ forwardToDaemon: mocks.forwardToDaemon }))
vi.mock('@/lib/custom-actions/repository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/custom-actions/repository')>()
  return { ...actual, listSafeActions: mocks.listSafeActions, getSafeAction: mocks.getSafeAction }
})
vi.mock('@/lib/custom-actions/execute', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/custom-actions/execute')>()
  return { ...actual, executeSetupTest: mocks.executeSetupTest }
})

import { GET as listActions, POST as createAction } from './route'
import { GET as getAction } from './[id]/route'
import { POST as testAction } from './[id]/test/route'

const safeAction = {
  id: 'send_update', name: 'Send update', description: 'Send the approved update.', provider: 'slack', method: 'POST', inputParams: [],
  state: 'ready', endpointConfigured: true, endpointHost: 'hooks.slack.com', isActive: false, activatedAt: null,
  definitionVersion: 1, lastTestedAt: '2026-08-10T00:00:00.000Z', lastTestOk: true, lastUsedAt: null, lastUseOk: null,
  directAgentIds: [], usedBySkills: [], originJobId: null, generatedSkillId: null, generatedCronId: null,
}

describe('Connected Action management contracts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    mocks.createServiceClient.mockReturnValue({ from: vi.fn() })
    mocks.createClient.mockResolvedValue({ auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'owner' } } }) } })
    mocks.forwardToDaemon.mockResolvedValue(new Response(JSON.stringify({ agents: [] }), { status: 200 }))
    mocks.listSafeActions.mockResolvedValue([safeAction])
    mocks.getSafeAction.mockResolvedValue(safeAction)
    mocks.executeSetupTest.mockResolvedValue({ ok: true, status: 'ok', durationMs: 10, result: 'Connection test completed.' })
  })

  it('denies a member before it can list or inspect any Action', async () => {
    mocks.isOwnerOrAdmin.mockResolvedValue(false)
    const list = await listActions()
    const detail = await getAction(new NextRequest('http://app.test/api/settings/actions/send_update'), { params: Promise.resolve({ id: 'send_update' }) })
    expect(list.status).toBe(403)
    expect(detail.status).toBe(403)
    expect(mocks.listSafeActions).not.toHaveBeenCalled()
    expect(mocks.getSafeAction).not.toHaveBeenCalled()
  })

  it('returns only the safe management projection from list and detail routes', async () => {
    const list = await listActions()
    const detail = await getAction(new NextRequest('http://app.test/api/settings/actions/send_update'), { params: Promise.resolve({ id: 'send_update' }) })
    const listBody = await list.json()
    const detailBody = await detail.json()
    expect(list.status).toBe(200)
    expect(detail.status).toBe(200)
    expect(listBody.actions[0]).toMatchObject({ id: 'send_update', endpointHost: 'hooks.slack.com' })
    expect(detailBody.action).toMatchObject({ id: 'send_update', state: 'ready' })
    expect(JSON.stringify({ listBody, detailBody })).not.toMatch(/ciphertext|endpoint_iv|endpoint_tag|request_template|query_template|secret/i)
  })

  it('rejects a recognized Connection secret in public create metadata without persisting or echoing it', async () => {
    const secret = 'https://hooks.slack.com/services/T000/B000/very-secret-value'
    const response = await createAction(new Request('http://app.test/api/settings/actions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: secret, description: 'Normal description', provider: 'slack', method: 'POST', inputParams: [] }),
    }))
    const body = await response.json()
    expect(response.status).toBe(400)
    expect(body).toEqual({ error: 'recognized_connection_secret' })
    expect(JSON.stringify(body)).not.toContain(secret)
    expect(mocks.createServiceClient).not.toHaveBeenCalled()
  })

  it('returns the safe Action plus a stable test result after a confirmed setup test', async () => {
    const response = await testAction(new NextRequest('http://app.test/api/settings/actions/send_update/test', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ definitionVersion: 1, sampleArgs: {}, confirmedRealEffect: true, invocationId: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65' }),
    }), { params: Promise.resolve({ id: 'send_update' }) })
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body).toEqual(expect.objectContaining({ ok: true, action: expect.objectContaining({ id: 'send_update' }), result: expect.objectContaining({ status: 'ok' }) }))
    expect(JSON.stringify(body)).not.toMatch(/ciphertext|endpoint_iv|endpoint_tag|request_template|query_template|secret/i)
  })
})
