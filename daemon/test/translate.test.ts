import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TurnTranslator, type AppSseEvent } from '../src/agent/translate.js'
import { peekLastRateLimitEvent, onRateLimitEvent, __resetRateLimitStoreForTests } from '../src/agent/rate-limit-store.js'

function collect(): { events: AppSseEvent[]; translator: TurnTranslator } {
  const events: AppSseEvent[] = []
  const translator = new TurnTranslator((e) => events.push(e), { model: 'claude-opus-4-8' })
  return { events, translator }
}

test('turno de texto simple: init → text_delta* → usage → result', () => {
  const { events, translator } = collect()

  translator.handle({ type: 'system', subtype: 'init', session_id: 'sess-1', model: 'claude-opus-4-8' })
  translator.handle({ type: 'stream_event', event: { type: 'message_start' } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'text' } } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hola ' } } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'mundo' } } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_stop', index: 0 } })
  translator.handle({
    type: 'result', subtype: 'success', session_id: 'sess-1', result: 'Hola mundo',
    total_cost_usd: 0.01, duration_ms: 1200, num_turns: 1, usage: { input_tokens: 10, output_tokens: 5 },
  })

  const types = events.map((e) => e.type)
  assert.deepEqual(types, ['init', 'text_delta', 'text_delta', 'usage', 'result'])

  // usage SIEMPRE antes de result (el cliente captura usageMeta y lo aplica en result)
  assert.ok(types.indexOf('usage') < types.indexOf('result'))

  const init = events[0] as Extract<AppSseEvent, { type: 'init' }>
  assert.equal(init.sessionId, 'sess-1')
  const usage = events.find((e) => e.type === 'usage') as Extract<AppSseEvent, { type: 'usage' }>
  assert.equal(usage.costUsd, 0.01)
  assert.equal(usage.inputTokens, 10)
  assert.equal(usage.model, 'claude-opus-4-8')
  const result = events.at(-1) as Extract<AppSseEvent, { type: 'result' }>
  assert.equal(result.text, 'Hola mundo')
  assert.equal(translator.sessionId, 'sess-1')
  assert.equal(translator.finalText, 'Hola mundo')
})

test('thinking + tool use: eventos y orden correctos', () => {
  const { events, translator } = collect()

  translator.handle({ type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'thinking' } } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'pensando…' } } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_stop', index: 0 } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'toolu_1', name: 'WebSearch' } } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"query":' } } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '"clima"}' } } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_stop', index: 1 } })

  assert.deepEqual(events.map((e) => e.type), [
    'thinking_start', 'thinking_delta', 'thinking_stop',
    'tool_start', 'tool_input_delta', 'tool_input_delta', 'tool_done',
  ])
  const toolStart = events[3] as Extract<AppSseEvent, { type: 'tool_start' }>
  assert.equal(toolStart.toolId, 'toolu_1')
  assert.equal(toolStart.toolName, 'WebSearch')
})

test('TodoWrite emite todos_update con la lista parseada', () => {
  const { events, translator } = collect()
  const todos = [{ content: 'hacer X', status: 'in_progress', activeForm: 'Haciendo X' }]

  translator.handle({ type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_2', name: 'TodoWrite' } } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify({ todos }) } } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_stop', index: 0 } })

  const update = events.find((e) => e.type === 'todos_update') as Extract<AppSseEvent, { type: 'todos_update' }>
  assert.ok(update, 'debe emitir todos_update')
  assert.equal(update.todos[0].content, 'hacer X')
  assert.equal(update.todos[0].status, 'in_progress')
})

test('resultado con error emite usage y luego error (no result)', () => {
  const { events, translator } = collect()
  translator.handle({ type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'text' } } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'parcial' } } })
  translator.handle({ type: 'result', subtype: 'error_during_execution', error: 'boom', usage: { input_tokens: 1, output_tokens: 1 } })

  const types = events.map((e) => e.type)
  assert.deepEqual(types, ['text_delta', 'usage', 'error'])
  assert.equal(translator.errored, true)
  // el texto acumulado queda disponible para /api/chat/complete
  assert.equal(translator.finalText, 'parcial')
})

test('resultado sin texto usa los deltas acumulados como fallback', () => {
  const { events, translator } = collect()
  translator.handle({ type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'text' } } })
  translator.handle({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'acumulado' } } })
  translator.handle({ type: 'result', subtype: 'success', usage: {} })

  const result = events.at(-1) as Extract<AppSseEvent, { type: 'result' }>
  assert.equal(result.type, 'result')
  assert.equal(result.text, 'acumulado')
})

test('usage captura los tokens de cache (no solo input/output crudos)', () => {
  const { events, translator } = collect()
  translator.handle({
    type: 'result', subtype: 'success', result: 'ok',
    total_cost_usd: 0.5, duration_ms: 1000, num_turns: 1,
    usage: { input_tokens: 15, output_tokens: 300, cache_read_input_tokens: 12000, cache_creation_input_tokens: 800 },
  })

  const usage = events.find((e) => e.type === 'usage') as Extract<AppSseEvent, { type: 'usage' }>
  assert.equal(usage.inputTokens, 15)
  assert.equal(usage.cacheReadTokens, 12000)
  assert.equal(usage.cacheCreationTokens, 800)
  assert.equal(translator.usage?.cacheReadTokens, 12000)
  assert.equal(translator.usage?.cacheCreationTokens, 800)
})

test('usage sin campos de cache en la respuesta cruda: default a 0, nunca undefined', () => {
  const { events } = collect()
  const t2 = new TurnTranslator((e) => events.push(e), {})
  t2.handle({ type: 'result', subtype: 'success', result: 'ok', usage: { input_tokens: 1, output_tokens: 1 } })
  const usage = events.find((e) => e.type === 'usage') as Extract<AppSseEvent, { type: 'usage' }>
  assert.equal(usage.cacheReadTokens, 0)
  assert.equal(usage.cacheCreationTokens, 0)
})

test('rate_limit_event: se emite como SSE informativo y se guarda en el store de proceso', () => {
  __resetRateLimitStoreForTests()
  const { events, translator } = collect()
  translator.handle({
    type: 'rate_limit_event',
    rate_limit_info: { status: 'allowed_warning', rateLimitType: 'seven_day', utilization: 82, resetsAt: 1234567890 },
  })

  const evt = events.find((e) => e.type === 'rate_limit') as Extract<AppSseEvent, { type: 'rate_limit' }>
  assert.ok(evt, 'debe emitir un evento rate_limit')
  assert.equal(evt.status, 'allowed_warning')
  assert.equal(evt.rateLimitType, 'seven_day')
  assert.equal(evt.utilization, 82)

  const stored = peekLastRateLimitEvent()
  assert.ok(stored)
  assert.equal(stored!.info.status, 'allowed_warning')
  assert.equal(stored!.info.utilization, 82)
  assert.ok(stored!.receivedAt)
})

test('rate_limit_event: no interfiere con el orden usage→result de un turno normal', () => {
  __resetRateLimitStoreForTests()
  const { events, translator } = collect()
  translator.handle({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed', utilization: 10 } })
  translator.handle({ type: 'result', subtype: 'success', result: 'ok', total_cost_usd: 0.01, usage: { input_tokens: 1, output_tokens: 1 } })

  const types = events.map((e) => e.type)
  assert.deepEqual(types, ['rate_limit', 'usage', 'result'])
})

test('rate_limit_event: los suscriptores de onRateLimitEvent se notifican en vivo (usage-watch)', () => {
  __resetRateLimitStoreForTests()
  const received: string[] = []
  const unsubscribe = onRateLimitEvent((record) => received.push(record.info.status))
  const { translator } = collect()

  translator.handle({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed_warning', utilization: 82 } })
  assert.deepEqual(received, ['allowed_warning'])

  unsubscribe()
  translator.handle({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected', utilization: 100 } })
  assert.deepEqual(received, ['allowed_warning'], 'tras unsubscribe, no debe recibir más eventos')
})
