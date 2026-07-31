import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkThresholds, checkImmediateEvent, type WatchState } from '../src/agent/usage-watch-core.js'

test('checkThresholds: cruza el umbral por primera vez ⇒ se avisa y se marca', () => {
  const out = checkThresholds({
    state: {},
    windows: [{ window: 'seven_day', utilization: 85 }],
    thresholdPct: 80,
  })
  assert.deepEqual(out.toAlert, [{ window: 'seven_day', utilization: 85 }])
  assert.equal(out.newState.seven_day, true)
})

test('checkThresholds: ya avisada y sigue arriba del umbral ⇒ NO se re-avisa', () => {
  const state: WatchState = { seven_day: true }
  const out = checkThresholds({
    state,
    windows: [{ window: 'seven_day', utilization: 90 }],
    thresholdPct: 80,
  })
  assert.deepEqual(out.toAlert, [])
  assert.equal(out.newState.seven_day, true)
})

test('checkThresholds: baja del umbral ⇒ se desarma para la próxima vez', () => {
  const state: WatchState = { seven_day: true }
  const out = checkThresholds({
    state,
    windows: [{ window: 'seven_day', utilization: 40 }],
    thresholdPct: 80,
  })
  assert.equal(out.newState.seven_day, false)
  assert.deepEqual(out.toAlert, [])
})

test('checkThresholds: desarmada y vuelve a cruzar ⇒ avisa de nuevo', () => {
  const state: WatchState = { seven_day: false }
  const out = checkThresholds({
    state,
    windows: [{ window: 'seven_day', utilization: 81 }],
    thresholdPct: 80,
  })
  assert.deepEqual(out.toAlert, [{ window: 'seven_day', utilization: 81 }])
})

test('checkThresholds: utilization null nunca cruza', () => {
  const out = checkThresholds({
    state: {},
    windows: [{ window: 'five_hour', utilization: null }],
    thresholdPct: 80,
  })
  assert.deepEqual(out.toAlert, [])
})

test('checkThresholds: varias ventanas, solo se avisan las que cruzan', () => {
  const out = checkThresholds({
    state: {},
    windows: [
      { window: 'five_hour', utilization: 10 },
      { window: 'seven_day', utilization: 95 },
    ],
    thresholdPct: 80,
  })
  assert.deepEqual(out.toAlert.map((w) => w.window), ['seven_day'])
})

test('checkImmediateEvent: allowed_warning nueva ⇒ avisa y marca', () => {
  const out = checkImmediateEvent({ state: {}, key: 'seven_day', status: 'allowed_warning' })
  assert.equal(out.shouldAlert, true)
  assert.equal(out.newState.seven_day, true)
})

test('checkImmediateEvent: rejected ya avisado ⇒ no re-avisa', () => {
  const out = checkImmediateEvent({ state: { seven_day: true }, key: 'seven_day', status: 'rejected' })
  assert.equal(out.shouldAlert, false)
})

test('checkImmediateEvent: allowed limpia el estado (se re-arma)', () => {
  const out = checkImmediateEvent({ state: { seven_day: true }, key: 'seven_day', status: 'allowed' })
  assert.equal(out.shouldAlert, false)
  assert.equal(out.newState.seven_day, false)
})

test('checkImmediateEvent: allowed sin estado previo no cambia nada', () => {
  const out = checkImmediateEvent({ state: {}, key: 'seven_day', status: 'allowed' })
  assert.equal(out.shouldAlert, false)
  assert.deepEqual(out.newState, {})
})
