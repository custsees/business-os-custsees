import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCanUseTool } from '../src/agent/engine.js'
import { questions } from '../src/agent/questions.js'
import type { RemoteApprovalTool } from '../src/agent/remote-mcp.js'

// Exercises the real makeCanUseTool handler (not a mock) for decision 12 —
// mcp-app-connections PRP 05, generalized to commit/direct_effect by
// dapta-mcp-integration PRP 04. The interactive-turn cases resolve the
// question through questions.resolve(), the exact same entrypoint
// /chat/answer uses, so this proves the real QuestionCard round-trip
// contract, not just an internal shortcut.

const gmailSend: RemoteApprovalTool = { connectionId: 'gmail', provider: 'composio', serverName: 'gmail', displayName: 'Gmail', toolName: 'GMAIL_SEND_EMAIL', policy: 'direct_effect' }
const daptaCommit: RemoteApprovalTool = { connectionId: 'dapta', provider: 'dapta', serverName: 'dapta', displayName: 'Dapta', toolName: 'commit_update_voice_agent', policy: 'commit' }
const daptaCreateVoiceAgent: RemoteApprovalTool = { connectionId: 'dapta', provider: 'dapta', serverName: 'dapta', displayName: 'Dapta', toolName: 'create_voice_agent', policy: 'direct_effect' }

const approvalIndex = new Map([
  ['mcp__gmail__GMAIL_SEND_EMAIL', gmailSend],
  ['mcp__dapta__commit_update_voice_agent', daptaCommit],
  ['mcp__dapta__create_voice_agent', daptaCreateVoiceAgent],
])

const stubOptions = { signal: new AbortController().signal, toolUseID: 'test-call', requestId: 'test-request' }

async function nextTick(): Promise<void> {
  await new Promise((resolve) => setImmediate(resolve))
}

test('canUseTool auto-allows a granted remote tool that is not flagged commit/direct_effect — no question asked', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), { approvalIndex, isCronTurn: false, locale: 'en' })
  const result = await canUseTool('mcp__gmail__GMAIL_LIST_DRAFTS', {}, stubOptions)
  assert.ok(result)
  assert.equal(result.behavior, 'allow')
  assert.equal(events.length, 0)
})

test('a preview-policy tool auto-allows exactly like a safe_read one — it has no side effect and never reaches the approval index', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), { approvalIndex, isCronTurn: false, locale: 'en' })
  const result = await canUseTool('mcp__dapta__preview_update_voice_agent', { instructions: 'new prompt' }, stubOptions)
  assert.ok(result)
  assert.equal(result.behavior, 'allow')
  assert.equal(events.length, 0, 'preview_update_voice_agent is absent from approvalIndex (only commit/direct_effect are indexed), so no QuestionCard should appear')
})

test('canUseTool denies a commit/direct_effect remote tool outright in a cron-context turn — no human to ask, so it never asks', async () => {
  for (const [toolName, expectedApp] of [['mcp__gmail__GMAIL_SEND_EMAIL', 'Gmail'], ['mcp__dapta__create_voice_agent', 'Dapta']] as const) {
    const events: any[] = []
    const canUseTool = makeCanUseTool((e) => events.push(e), { approvalIndex, isCronTurn: true, locale: 'en' })
    const result = await canUseTool(toolName, {}, stubOptions)
    assert.ok(result)
    assert.equal(result.behavior, 'deny')
    assert.match((result as { message: string }).message, new RegExp(expectedApp))
    assert.ok(!events.some((e) => e.type === 'ask_user_question'), 'un turno cron nunca debe emitir una pregunta')
  }
})

test('canUseTool asks with purpose "tool_approval" in an interactive turn and allows once the human confirms Yes', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), { approvalIndex, isCronTurn: false, locale: 'en' })

  const resultPromise = canUseTool('mcp__gmail__GMAIL_SEND_EMAIL', {}, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  assert.ok(ask, 'debe emitir ask_user_question antes de permitir una acción remota commit/direct_effect')
  assert.equal(ask.purpose, 'tool_approval')
  assert.match(ask.questions[0].question, /Gmail/)

  const resolved = questions.resolve(ask.requestId, { [ask.questions[0].question]: 'Yes, allow' })
  assert.equal(resolved, true)

  const result = await resultPromise
  assert.ok(result)
  assert.equal(result.behavior, 'allow')
})

test('canUseTool denies when the human answers No — nothing runs', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), { approvalIndex, isCronTurn: false, locale: 'en' })

  const resultPromise = canUseTool('mcp__gmail__GMAIL_SEND_EMAIL', {}, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  questions.resolve(ask.requestId, { [ask.questions[0].question]: 'No, cancel' })

  const result = await resultPromise
  assert.ok(result)
  assert.equal(result.behavior, 'deny')
})

test('a commit tool denies when the human answers No — the QuestionRegistry\'s real 5-minute timeout resolves through this identical branch (answers falsy), not a separate code path, so this also covers the timeout case', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), { approvalIndex, isCronTurn: false, locale: 'en' })

  const resultPromise = canUseTool('mcp__dapta__commit_update_voice_agent', { preview_token: 'abc' }, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  questions.resolve(ask.requestId, { [ask.questions[0].question]: 'No, cancel' })

  const result = await resultPromise
  assert.ok(result)
  assert.equal(result.behavior, 'deny')
})

test('a commit tool asks the plain confirmation question — Dapta already ran the preview and showed the diff in chat', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), { approvalIndex, isCronTurn: false, locale: 'en' })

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

test('create_voice_agent (direct_effect, no provider preview) includes a normalized field summary in its confirmation — never the raw input', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), { approvalIndex, isCronTurn: false, locale: 'en' })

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
  const canUseTool = makeCanUseTool((e) => events.push(e), { approvalIndex, isCronTurn: false, locale: 'en' })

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
  const canUseTool = makeCanUseTool((e) => events.push(e), { approvalIndex, isCronTurn: false, locale: 'en' })
  const resultPromise = canUseTool('AskUserQuestion', { questions: [{ question: 'Pick one', options: [{ label: 'A' }, { label: 'B' }] }] }, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  assert.equal(ask.purpose, 'agent_question')
  questions.resolve(ask.requestId, { 'Pick one': 'A' })
  await resultPromise
})
