import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cronJobSchema, matchesAutonomyMode } from '../src/scheduler/types.js'

// autonomy-family-mode PRP 06 — matchesAutonomyMode is the pure predicate
// scheduler.ts's shouldSchedule() calls; testable directly without
// instantiating Scheduler (fs/croner/registry). types.ts only imports zod
// (no config.js), same property scheduler-telegram.test.ts relies on.

test('matchesAutonomyMode: job.mode ausente ⇒ siempre true (carry-over rule)', () => {
  assert.equal(matchesAutonomyMode(undefined, 'business'), true)
  assert.equal(matchesAutonomyMode(undefined, 'family'), true)
})

test('matchesAutonomyMode: job.mode fijo ⇒ solo coincide con ese modo', () => {
  assert.equal(matchesAutonomyMode('family', 'family'), true)
  assert.equal(matchesAutonomyMode('family', 'business'), false)
  assert.equal(matchesAutonomyMode('business', 'business'), true)
  assert.equal(matchesAutonomyMode('business', 'family'), false)
})

test('schema: job sin mode carga con mode undefined (los 5 crons de hoy)', () => {
  const job = cronJobSchema.parse({ id: 'daily-briefing', schedule: '0 8 * * *', prompt: 'x' })
  assert.equal(job.mode, undefined)
})

test('schema: acepta mode business/family explícito', () => {
  const family = cronJobSchema.parse({ id: 'a', schedule: '0 8 * * *', prompt: 'x', mode: 'family' })
  assert.equal(family.mode, 'family')
  const business = cronJobSchema.parse({ id: 'b', schedule: '0 8 * * *', prompt: 'x', mode: 'business' })
  assert.equal(business.mode, 'business')
})

test('schema: rechaza un mode que no sea business/family', () => {
  const r = cronJobSchema.safeParse({ id: 'a', schedule: '0 8 * * *', prompt: 'x', mode: 'personal' })
  assert.equal(r.success, false)
})
