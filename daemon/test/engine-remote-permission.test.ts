import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCanUseTool } from '../src/agent/engine.js'
import { questions } from '../src/agent/questions.js'
import type { RemoteMutatingTool } from '../src/agent/remote-mcp.js'

// Exercises the real makeCanUseTool handler (not a mock) for decision 12 —
// mcp-app-connections PRP 05. The interactive-turn cases resolve the
// question through questions.resolve(), the exact same entrypoint
// /chat/answer uses, so this proves the real QuestionCard round-trip
// contract, not just an internal shortcut.

const mutatingTool: RemoteMutatingTool = { serverName: 'gmail', displayName: 'Gmail', toolLabel: 'GMAIL_SEND_EMAIL' }
const mutatingIndex = new Map([['mcp__gmail__GMAIL_SEND_EMAIL', mutatingTool]])

const stubOptions = { signal: new AbortController().signal, toolUseID: 'test-call', requestId: 'test-request' }

async function nextTick(): Promise<void> {
  await new Promise((resolve) => setImmediate(resolve))
}

test('canUseTool auto-allows a granted remote tool that is not flagged mutating — no question asked', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), { mutatingIndex, isCronTurn: false, locale: 'en' })
  const result = await canUseTool('mcp__gmail__GMAIL_LIST_DRAFTS', {}, stubOptions)
  assert.ok(result)
  assert.equal(result.behavior, 'allow')
  assert.equal(events.length, 0)
})

test('canUseTool denies a mutating remote tool outright in a cron-context turn — no human to ask, so it never asks', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), { mutatingIndex, isCronTurn: true, locale: 'en' })
  const result = await canUseTool('mcp__gmail__GMAIL_SEND_EMAIL', {}, stubOptions)
  assert.ok(result)
  assert.equal(result.behavior, 'deny')
  assert.match((result as { message: string }).message, /Gmail/)
  assert.ok(!events.some((e) => e.type === 'ask_user_question'), 'un turno cron nunca debe emitir una pregunta')
})

test('canUseTool asks in an interactive turn and allows once the human confirms Yes', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), { mutatingIndex, isCronTurn: false, locale: 'en' })

  const resultPromise = canUseTool('mcp__gmail__GMAIL_SEND_EMAIL', {}, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  assert.ok(ask, 'debe emitir ask_user_question antes de permitir una acción remota mutating')
  assert.match(ask.questions[0].question, /Gmail/)

  const resolved = questions.resolve(ask.requestId, { [ask.questions[0].question]: 'Yes, allow' })
  assert.equal(resolved, true)

  const result = await resultPromise
  assert.ok(result)
  assert.equal(result.behavior, 'allow')
})

test('canUseTool denies when the human answers No — nothing runs', async () => {
  const events: any[] = []
  const canUseTool = makeCanUseTool((e) => events.push(e), { mutatingIndex, isCronTurn: false, locale: 'en' })

  const resultPromise = canUseTool('mcp__gmail__GMAIL_SEND_EMAIL', {}, stubOptions)
  await nextTick()
  const ask = events.find((e) => e.type === 'ask_user_question')
  questions.resolve(ask.requestId, { [ask.questions[0].question]: 'No, cancel' })

  const result = await resultPromise
  assert.ok(result)
  assert.equal(result.behavior, 'deny')
})
