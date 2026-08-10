import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ createClient: vi.fn(), createServiceClient: vi.fn(), getUserRole: vi.fn(), getLocale: vi.fn(), loadFleetAccessInfo: vi.fn(), resolveAuthorizedAgentId: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('@/lib/auth-utils', () => ({ getUserRole: mocks.getUserRole }))
vi.mock('@/i18n/getLocale', () => ({ getLocale: mocks.getLocale }))
vi.mock('@/lib/agent-access', () => ({ loadFleetAccessInfo: mocks.loadFleetAccessInfo, resolveAuthorizedAgentId: mocks.resolveAuthorizedAgentId }))

import { POST } from './route'

describe('chat proxy Connection-secret ingress guard', () => {
  const upstreamFetch = vi.fn()
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubGlobal('fetch', upstreamFetch)
    mocks.createClient.mockResolvedValue({ auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65' } } }) } })
    mocks.getUserRole.mockResolvedValue('owner')
    mocks.getLocale.mockResolvedValue('en')
    mocks.loadFleetAccessInfo.mockResolvedValue([])
    mocks.resolveAuthorizedAgentId.mockReturnValue('operator')
    upstreamFetch.mockResolvedValue(new Response('data: {"type":"result","text":"ok"}\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } }))
  })

  it('redacts a recognized endpoint before the app forwards it to the daemon', async () => {
    const secret = 'https://hooks.slack.com/services/T000/B000/secret'
    const response = await POST(new Request('http://app.test/api/chat/stream', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: `Send to ${secret}` }) }))
    expect(response.status).toBe(200)
    const sent = JSON.parse(upstreamFetch.mock.calls[0]?.[1]?.body as string) as { message: string; actor: unknown }
    expect(sent.message).toBe('Send to [WEBHOOK URL REDACTED]')
    expect(JSON.stringify(sent)).not.toContain(secret)
    expect(sent.actor).toEqual({ kind: 'user', userId: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65' })
  })

  it('keeps ordinary URLs usable through the proxy', async () => {
    await POST(new Request('http://app.test/api/chat/stream', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'Read https://example.com/guide' }) }))
    const sent = JSON.parse(upstreamFetch.mock.calls[0]?.[1]?.body as string) as { message: string }
    expect(sent.message).toBe('Read https://example.com/guide')
  })
})
