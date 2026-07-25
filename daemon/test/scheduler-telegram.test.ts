import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cronJobSchema, telegramDestinations } from '../src/scheduler/types.js'

// types.ts solo importa zod (no config.js), así que estos tests corren sin el
// env del daemon — igual que registry-core.test.ts.

test('telegramDestinations: legacy false/ausente ⇒ sin destinos', () => {
  assert.deepEqual(telegramDestinations({ telegram: false }), [])
  assert.deepEqual(telegramDestinations({ telegram: undefined as unknown as false }), [])
})

test('telegramDestinations: legacy true ⇒ allowlist', () => {
  assert.deepEqual(telegramDestinations({ telegram: true }), ['allowlist'])
})

test('telegramDestinations: un target objeto ⇒ lista de un target', () => {
  const target = { chatId: '-1004328014268', threadId: 2 }
  assert.deepEqual(telegramDestinations({ telegram: target }), [target])
})

test('telegramDestinations: array mixto se conserva tal cual', () => {
  const target = { chatId: '-100123', threadId: 5 }
  assert.deepEqual(
    telegramDestinations({ telegram: ['allowlist', target] }),
    ['allowlist', target],
  )
})

test('schema: legacy telegram:true carga y default es false', () => {
  const withTrue = cronJobSchema.parse({ id: 'a', schedule: '0 8 * * *', prompt: 'x', telegram: true })
  assert.equal(withTrue.telegram, true)
  const withoutField = cronJobSchema.parse({ id: 'b', schedule: '0 8 * * *', prompt: 'x' })
  assert.equal(withoutField.telegram, false)
})

test('schema: acepta target de grupo con threadId', () => {
  const job = cronJobSchema.parse({
    id: 'reporte', schedule: '0 8 * * *', prompt: 'x',
    telegram: { chatId: '-1004328014268', threadId: 2 },
  })
  assert.deepEqual(telegramDestinations(job), [{ chatId: '-1004328014268', threadId: 2 }])
})

test('schema: rechaza chatId no numérico', () => {
  const r = cronJobSchema.safeParse({
    id: 'x', schedule: '0 8 * * *', prompt: 'x',
    telegram: { chatId: '@micanal' },
  })
  assert.equal(r.success, false)
})

test('schema: rechaza threadId cero o negativo', () => {
  const zero = cronJobSchema.safeParse({
    id: 'x', schedule: '0 8 * * *', prompt: 'x',
    telegram: { chatId: '-100123', threadId: 0 },
  })
  assert.equal(zero.success, false)
  const neg = cronJobSchema.safeParse({
    id: 'x', schedule: '0 8 * * *', prompt: 'x',
    telegram: { chatId: '-100123', threadId: -3 },
  })
  assert.equal(neg.success, false)
})

test('schema: rechaza array vacío de destinos', () => {
  const r = cronJobSchema.safeParse({
    id: 'x', schedule: '0 8 * * *', prompt: 'x', telegram: [],
  })
  assert.equal(r.success, false)
})
