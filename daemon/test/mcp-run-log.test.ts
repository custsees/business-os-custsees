import test from 'node:test'
import assert from 'node:assert/strict'
import { startMcpRun, finishMcpRun } from '../src/agent/mcp-run-log.js'
import type { McFetcher } from '../src/agent/mcp-run-log.js'
import type { RemoteToolMeta } from '../src/agent/remote-mcp.js'
import type { McResponse } from '../src/mc/client.js'

const tool: RemoteToolMeta = { connectionId: 'gmail', provider: 'composio', serverName: 'gmail', displayName: 'Gmail', toolName: 'GMAIL_LIST_DRAFTS', policy: 'safe_read' }
const userCtx = { agentId: 'operator', chatSessionId: 'chat-1', source: 'agent' as const, actor: { kind: 'user' as const, userId: 'user-uuid' } }

function stubFetcher(response: McResponse<any>, calls: Array<{ path: string; init: any }> = []): McFetcher {
  return (async (path: string, init?: any) => {
    calls.push({ path, init })
    return response
  }) as McFetcher
}

test('startMcpRun allows and returns an invocationId when the app allows', async () => {
  const calls: Array<{ path: string; init: any }> = []
  const result = await startMcpRun(tool, userCtx, stubFetcher({ ok: true, status: 200, body: { allowed: true } }, calls))
  assert.equal(result.allowed, true)
  assert.ok(result.invocationId, 'a real invocationId should be minted for the app request')
  assert.equal(calls[0]?.path, '/api/openclaw/mcp-connections/runs/start')
  assert.equal(calls[0]?.init.body.toolName, 'GMAIL_LIST_DRAFTS')
  assert.equal(calls[0]?.init.body.connectionId, 'gmail')
  assert.equal(calls[0]?.init.body.actor.userId, 'user-uuid')
})

test('startMcpRun denies and surfaces limit/retryAfterMs on a real 429 from the app', async () => {
  const result = await startMcpRun(tool, userCtx, stubFetcher({ ok: false, status: 429, body: { allowed: false, limit: 200, retryAfterMs: 90_000 } }))
  assert.equal(result.allowed, false)
  assert.equal(result.limit, 200)
  assert.equal(result.retryAfterMs, 90_000)
  assert.equal(result.invocationId, null, 'a denied call must never claim a run row')
})

test('startMcpRun fails OPEN when the app is unreachable (status 0) — a logging outage never blocks a real tool call', async () => {
  const result = await startMcpRun(tool, userCtx, stubFetcher({ ok: false, status: 0, body: { error: 'mission-control unreachable' } }))
  assert.equal(result.allowed, true)
  assert.equal(result.invocationId, null, 'no row was actually claimed, so nothing should later be finalized either')
})

test('startMcpRun fails OPEN on a 5xx from the app too, not only total unreachability', async () => {
  const result = await startMcpRun(tool, userCtx, stubFetcher({ ok: false, status: 500, body: { error: 'internal' } }))
  assert.equal(result.allowed, true)
})

test('startMcpRun skips the network call entirely when the turn has no trusted actor', async () => {
  const calls: Array<{ path: string; init: any }> = []
  const noActorCtx = { ...userCtx, actor: null }
  const result = await startMcpRun(tool, noActorCtx, stubFetcher({ ok: true, status: 200, body: { allowed: true } }, calls))
  assert.equal(result.allowed, true)
  assert.equal(calls.length, 0, 'no actor ⇒ no request at all, not even one the app would reject')
})

test('finishMcpRun is a no-op when no invocationId was ever claimed', async () => {
  const calls: Array<{ path: string; init: any }> = []
  finishMcpRun(null, { status: 'unknown', ok: null }, stubFetcher({ ok: true, status: 200, body: {} }, calls))
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(calls.length, 0)
})

test('finishMcpRun fires the finish request with the given invocationId, without blocking its caller', async () => {
  const calls: Array<{ path: string; init: any }> = []
  finishMcpRun('some-invocation-id', { status: 'unknown', ok: null }, stubFetcher({ ok: true, status: 200, body: {} }, calls))
  // finishMcpRun returns synchronously (fire-and-forget) — the request lands on a later tick.
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(calls[0]?.path, '/api/openclaw/mcp-connections/runs/finish')
  assert.equal(calls[0]?.init.body.invocationId, 'some-invocation-id')
  assert.equal(calls[0]?.init.body.status, 'unknown')
  assert.equal(calls[0]?.init.body.ok, null)
})

test('finishMcpRun never throws even if the fetcher itself rejects', async () => {
  const throwingFetcher: McFetcher = (async () => { throw new Error('network exploded') }) as McFetcher
  assert.doesNotThrow(() => finishMcpRun('id', { status: 'unknown', ok: null }, throwingFetcher))
  await new Promise((resolve) => setImmediate(resolve))
})
