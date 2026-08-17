import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCanUseTool } from '../src/agent/engine.js'
import { questions } from '../src/agent/questions.js'
import type { RemoteToolMeta } from '../src/agent/remote-mcp.js'
import type { McFetcher, McpRunContext } from '../src/agent/mcp-run-log.js'

// Exercises the real makeCanUseTool handler (not a mock) for decision 12 —
// mcp-app-connections PRP 05, generalized to commit/direct_effect by
// dapta-mcp-integration PRP 04, and extended with the rate-limit gate +
// run log by PRP 05. The interactive-turn cases resolve the question
// through questions.resolve(), the exact same entrypoint /chat/answer
// uses, so this proves the real QuestionCard round-trip contract, not just
// an internal shortcut. The rate-limit/run-log network call is stubbed via
// mcFetcher (this codebase's established injection-seam pattern, e.g.
// Dapta's transportFactory) — never a real network call in a unit test.

const gmailRead: RemoteToolMeta = { connectionId: 'gmail', provider: 'composio', serverName: 'gmail', displayName: 'Gmail', toolName: 'GMAIL_LIST_DRAFTS', policy: 'safe_read' }
const gmailSend: RemoteToolMeta = { connectionId: 'gmail', provider: 'composio', serverName: 'gmail', displayName: 'Gmail', toolName: 'GMAIL_SEND_EMAIL', policy: 'direct_effect' }
const daptaPreview: RemoteToolMeta = { connectionId: 'dapta', provider: 'dapta', serverName: 'dapta', displayName: 'Dapta', toolName: 'preview_update_voice_agent', policy: 'preview' }
const daptaCommit: RemoteToolMeta = { connectionId: 'dapta', provider: 'dapta', serverName: 'dapta', displayName: 'Dapta', toolName: 'commit_update_voice_agent', policy: 'commit' }
const daptaCreateVoiceAgent: RemoteToolMeta = { connectionId: 'dapta', provider: 'dapta', serverName: 'dapta', displayName: 'Dapta', toolName: 'create_voice_agent', policy: 'direct_effect' }

const toolIndex = new Map([
  ['mcp__gmail__GMAIL_LIST_DRAFTS', gmailRead],
  ['mcp__gmail__GMAIL_SEND_EMAIL', gmailSend],
  ['mcp__dapta__preview_update_voice_agent', daptaPreview],
  ['mcp__dapta__commit_update_voice_agent', daptaCommit],
  ['mcp__dapta__create_voice_agent', daptaCreateVoiceAgent],
])

const runContext: McpRunContext = { agentId: 'operator', chatSessionId: 'chat-1', source: 'agent', actor: { kind: 'user', userId: 'user-uuid' } }

const stubOptions = { signal: new AbortController().signal, toolUseID: 'test-call', requestId: 'test-request' }

async function nextTick(): Promise<void> {
  await new Promise((resolve) => setImmediate(resolve))
}

/** Always allows the rate-limit gate — the default for every test that isn't specifically about rate limiting. */
function allowFetcher(calls: Array<{ path: string; body: any }> = []): McFetcher {
  return (async (path: string, init?: any) => {
    calls.push({ path, body: init?.body })
    if (path.endsWith('/runs/start')) return { ok: true, status: 200, body: { allowed: true } }
    return { ok: true, status: 200, body: { ok: true } }
  }) as McFetcher
}

function denyFetcher(limit: number, retryAfterMs: number): McFetcher {
  return (async (path: string) => {
    if (path.endsWith('/runs/start')) return { ok: false, status: 429, body: { allowed: false, limit, retryAfterMs } }
    return { ok: true, status: 200, body: { ok: true } }
  }) as McFetcher
}

function baseRemote(overrides: Partial<{ toolIndex: Map<string, RemoteToolMeta>; isCronTurn: boolean; mcFetcher: McFetcher; runContext: McpRunContext }> = {}) {
  return { toolIndex, isCronTurn: false, locale: 'en' as const, runContext, mcFetcher: allowFetcher(), ...overrides }
}

test('canUseTool auto-allows a granted remote tool that is not flagged commit/direct_effect — no question asked, but still gated/logged', async () => {
  const events: any[] = []
  const calls: Array<{ path: string; body: any }> = []
  const canUseTool = makeCanUseTool((e) => events.push(e), baseRemote({ mcFetcher: allowFetcher(calls) }))
  const result = await canUseTool('mcp__gmail__GMAIL_LIST_DRAFTS', {}, stubOptions)
  assert.ok(result)
  assert.equal(result.behavior, 'allow')
  assert.equal(events.length, 0)
  await nextTick()
  assert.ok(calls.some((c) => c.path.endsWith('/runs/start')), 'a safe_read call still goes through the rate-limit gate — PRP 05 counts every non-health attempt, not only approval-gated ones')
})

test('a preview-policy tool auto-allows and is gated/logged exactly like a safe_read one — no QuestionCard either way', async () => {
  const events: any[] = []
  const calls: Array<{ path: string; body: any }> = []
  const canUseTool = makeCanUseTool((e) => events.push(e), baseRemote({ mcFetcher: allowFetcher(calls) }))
  const result = await canUseTool('mcp__dapta__preview_update_voice_agent', { instructions: 'new prompt' }, stubOptions)
  assert.ok(result)
  assert.equal(result.behavior, 'allow')
  assert.equal(events.length, 0, 'preview has no side effect and no QuestionCard')
  await nextTick()
  assert.ok(calls.some((c) => c.path.endsWith('/runs/start') && c.body.policy === 'preview'))
})

test('canUseTool denies outright when the rate limit is exceeded for a non-approval tool, naming the connection and a retry window', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), baseRemote({ mcFetcher: denyFetcher(200, 90_000) }))
  const result = await canUseTool('mcp__gmail__GMAIL_LIST_DRAFTS', {}, stubOptions)
  assert.ok(result)
  assert.equal(result.behavior, 'deny')
  assert.match((result as { message: string }).message, /Gmail/)
  assert.equal(events.length, 0, 'a rate-limit denial is not a question — nothing to ask a human')
})

test('canUseTool denies a commit/direct_effect remote tool outright in a cron-context turn — no human to ask, so it never asks, and never even reaches the rate-limit gate', async () => {
  for (const [toolName, expectedApp] of [['mcp__gmail__GMAIL_SEND_EMAIL', 'Gmail'], ['mcp__dapta__create_voice_agent', 'Dapta']] as const) {
    const events: any[] = []
    const calls: Array<{ path: string; body: any }> = []
    const canUseTool = makeCanUseTool((e) => events.push(e), baseRemote({ isCronTurn: true, mcFetcher: allowFetcher(calls) }))
    const result = await canUseTool(toolName, {}, stubOptions)
    assert.ok(result)
    assert.equal(result.behavior, 'deny')
    assert.match((result as { message: string }).message, new RegExp(expectedApp))
    assert.ok(!events.some((e) => e.type === 'ask_user_question'), 'un turno cron nunca debe emitir una pregunta')
    await nextTick()
    assert.equal(calls.length, 0, 'a call denied before asking anyone must never consume rate-limit quota')
  }
})

test('canUseTool asks with purpose "tool_approval" in an interactive turn and allows once the human confirms Yes, only THEN consuming rate-limit quota', async () => {
  const events: any[] = []
  const calls: Array<{ path: string; body: any }> = []
  const canUseTool = makeCanUseTool((e) => events.push(e), baseRemote({ mcFetcher: allowFetcher(calls) }))

  const resultPromise = canUseTool('mcp__gmail__GMAIL_SEND_EMAIL', {}, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  assert.ok(ask, 'debe emitir ask_user_question antes de permitir una acción remota commit/direct_effect')
  assert.equal(ask.purpose, 'tool_approval')
  assert.match(ask.questions[0].question, /Gmail/)
  assert.equal(calls.length, 0, 'no rate-limit call before the human answers')

  const resolved = questions.resolve(ask.requestId, { [ask.questions[0].question]: 'Yes, allow' })
  assert.equal(resolved, true)

  const result = await resultPromise
  assert.ok(result)
  assert.equal(result.behavior, 'allow')
  await nextTick()
  assert.ok(calls.some((c) => c.path.endsWith('/runs/start')), 'an APPROVED commit/direct_effect call does consume rate-limit quota')
})

test('a commit tool denies when the human answers No — the QuestionRegistry\'s real 5-minute timeout resolves through this identical branch (answers falsy), not a separate code path, so this also covers the timeout case; no rate-limit quota is consumed either way', async () => {
  const events: any[] = []
  const calls: Array<{ path: string; body: any }> = []
  const canUseTool = makeCanUseTool((e) => events.push(e), baseRemote({ mcFetcher: allowFetcher(calls) }))

  const resultPromise = canUseTool('mcp__dapta__commit_update_voice_agent', { preview_token: 'abc' }, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  questions.resolve(ask.requestId, { [ask.questions[0].question]: 'No, cancel' })

  const result = await resultPromise
  assert.ok(result)
  assert.equal(result.behavior, 'deny')
  await nextTick()
  assert.equal(calls.length, 0, 'a declined approval consumes no provider quota — the provider was never called')
})

test('a commit tool asks the plain confirmation question — Dapta already ran the preview and showed the diff in chat', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), baseRemote())

  const resultPromise = canUseTool('mcp__dapta__commit_update_voice_agent', { preview_token: 'abc' }, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  assert.match(ask.questions[0].question, /commit_update_voice_agent/)
  assert.match(ask.questions[0].question, /Dapta/)
  // The commit question is generic — it never leaks the raw preview_token
  // input into the confirmation card.
  assert.doesNotMatch(ask.questions[0].question, /abc/)

  questions.resolve(ask.requestId, { [ask.questions[0].question]: 'Yes, allow' })
  const result = await resultPromise
  assert.ok(result)
  assert.equal(result.behavior, 'allow')
})

test('an approved commit/direct_effect call still denies if the rate limit is exceeded once quota is finally checked', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), baseRemote({ mcFetcher: denyFetcher(3, 3_600_000) }))

  const resultPromise = canUseTool('mcp__dapta__create_voice_agent', { agent_name: 'X' }, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  questions.resolve(ask.requestId, { [ask.questions[0].question]: 'Yes, allow' })

  const result = await resultPromise
  assert.ok(result)
  assert.equal(result.behavior, 'deny')
  assert.match((result as { message: string }).message, /Dapta/)
})

test('create_voice_agent (direct_effect, no provider preview) includes a normalized field summary in its confirmation — never the raw input', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), baseRemote())

  const input = {
    agent_name: 'Sales Assistant',
    agent_purpose: '103',
    voice_language: 'en-US',
    instructions: 'a very long system prompt that must never leak into the approval card',
    company_description: 'also must never leak',
  }
  const resultPromise = canUseTool('mcp__dapta__create_voice_agent', input, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  assert.equal(ask.purpose, 'tool_approval')
  const question = ask.questions[0].question as string
  assert.match(question, /Sales Assistant/)
  assert.match(question, /Lead Qualification/, 'purpose code 103 should resolve to its label')
  assert.match(question, /en-US/)
  assert.doesNotMatch(question, /very long system prompt/)
  assert.doesNotMatch(question, /must never leak/)

  questions.resolve(ask.requestId, { [question]: 'Yes, allow' })
  const result = await resultPromise
  assert.ok(result)
  assert.equal(result.behavior, 'allow')
})

test('create_voice_agent with no recognizable fields still asks — a missing summary is not a missing gate', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), baseRemote())

  const resultPromise = canUseTool('mcp__dapta__create_voice_agent', {}, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  assert.ok(ask, 'must still gate the call even with an empty/unrecognized input shape')

  questions.resolve(ask.requestId, { [ask.questions[0].question]: 'No, cancel' })
  const result = await resultPromise
  assert.ok(result)
  assert.equal(result.behavior, 'deny')
})

test('AskUserQuestion emits purpose "agent_question", never "tool_approval"', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), baseRemote())
  const resultPromise = canUseTool('AskUserQuestion', { questions: [{ question: 'Pick one', options: [{ label: 'A' }, { label: 'B' }] }] }, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  assert.equal(ask.purpose, 'agent_question')
  questions.resolve(ask.requestId, { 'Pick one': 'A' })
  await resultPromise
})
