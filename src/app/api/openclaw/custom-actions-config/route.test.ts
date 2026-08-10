import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  process.env.OPENCLAW_GATEWAY_TOKEN = 'custom-actions-config-test-token'
})

const mocks = vi.hoisted(() => ({
  createServiceClient: vi.fn(),
  listActivePublicActions: vi.fn(),
}))

vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('@/lib/custom-actions/repository', () => ({ listActivePublicActions: mocks.listActivePublicActions }))

import { GET } from './route'

describe('GET /api/openclaw/custom-actions-config', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.createServiceClient.mockReturnValue({ service: true })
    mocks.listActivePublicActions.mockResolvedValue([{
      id: 'send_update', name: 'Send update', description: 'Send the approved update.', provider: 'slack',
      inputParams: [{ name: 'message', label: 'Message', description: 'Text to send', type: 'text', required: true }],
    }])
  })

  it('rejects calls without the daemon bearer before querying Action state', async () => {
    const response = await GET(new Request('http://app.test/api/openclaw/custom-actions-config'))
    expect(response.status).toBe(401)
    expect(mocks.createServiceClient).not.toHaveBeenCalled()
    expect(mocks.listActivePublicActions).not.toHaveBeenCalled()
  })

  it('returns only the active public Action contract and never a Connection secret or request definition', async () => {
    const response = await GET(new Request('http://app.test/api/openclaw/custom-actions-config', {
      headers: { authorization: 'Bearer custom-actions-config-test-token' },
    }))
    const payload = await response.json()
    expect(response.status).toBe(200)
    expect(payload).toEqual({ actions: [expect.objectContaining({ id: 'send_update', provider: 'slack', inputParams: [expect.objectContaining({ name: 'message' })] })] })
    expect(JSON.stringify(payload)).not.toMatch(/hooks\.slack\.com|ciphertext|endpoint|template|query|secret|payload|authorization/i)
  })

  it('fails closed when the app cannot read the safe Action catalog', async () => {
    mocks.listActivePublicActions.mockRejectedValue(new Error('database unavailable'))
    const response = await GET(new Request('http://app.test/api/openclaw/custom-actions-config', {
      headers: { authorization: 'Bearer custom-actions-config-test-token' },
    }))
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'config_read_failed' })
  })
})
