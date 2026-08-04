import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runProbe, ProbeUnsupportedError, PROBE_CACHE_TTL_MS, type UsageProbe, type RawProbeResult } from '../src/agent/usage-probe-core.js'

function rawOk(overrides: Partial<RawProbeResult> = {}): RawProbeResult {
  return {
    subscription_type: 'max',
    rate_limits_available: true,
    rate_limits: {
      five_hour: { utilization: 12, resets_at: '2026-08-01T00:00:00Z' },
      seven_day: { utilization: 45, resets_at: '2026-08-05T00:00:00Z' },
    },
    session: { total_cost_usd: 1.23, model_usage: { 'claude-opus-5': { costUSD: 1.23 } } },
    ...overrides,
  }
}

test('sin cache: pregunta y arma el UsageProbe disponible', async () => {
  let called = 0
  const out = await runProbe({
    cache: null,
    cacheAt: 0,
    probeFn: async () => { called++; return rawOk() },
    now: 1_000_000,
  })
  assert.equal(called, 1)
  assert.equal(out.probe.available, true)
  assert.equal(out.probe.subscriptionType, 'max')
  assert.equal(out.probe.rateLimits.length, 2)
  assert.deepEqual(out.probe.rateLimits[0], { window: 'five_hour', utilization: 12, resetsAt: '2026-08-01T00:00:00Z' })
  assert.equal(out.probe.session?.totalCostUsd, 1.23)
})

test('model_scoped se aplana junto a las ventanas fijas', async () => {
  const out = await runProbe({
    cache: null,
    cacheAt: 0,
    probeFn: async () => rawOk({
      rate_limits: {
        seven_day_opus: { utilization: 70, resets_at: null },
        model_scoped: [{ display_name: 'Fable', utilization: 5, resets_at: null }],
      },
    }),
    now: 1,
  })
  assert.deepEqual(out.probe.rateLimits.map((w) => w.window), ['seven_day_opus', 'Fable'])
})

test('rate_limits_available false: no-subscription, session sigue poblada', async () => {
  const out = await runProbe({
    cache: null,
    cacheAt: 0,
    probeFn: async () => rawOk({ rate_limits_available: false, rate_limits: null }),
    now: 1,
  })
  assert.equal(out.probe.available, false)
  assert.equal(out.probe.reason, 'no-subscription')
  assert.equal(out.probe.rateLimits.length, 0)
  assert.ok(out.probe.session, 'el costo sigue disponible aunque no haya cupo')
  assert.equal(out.probe.session?.totalCostUsd, 1.23)
})

test('ProbeUnsupportedError: reason sdk-unsupported, session null', async () => {
  const out = await runProbe({
    cache: null,
    cacheAt: 0,
    probeFn: async () => { throw new ProbeUnsupportedError('no existe') },
    now: 1,
  })
  assert.equal(out.probe.available, false)
  assert.equal(out.probe.reason, 'sdk-unsupported')
  assert.equal(out.probe.session, null)
})

test('fallo genérico: reason probe-failed', async () => {
  let warned: unknown = null
  const out = await runProbe({
    cache: null,
    cacheAt: 0,
    probeFn: async () => { throw new Error('timeout') },
    now: 1,
    onWarn: (err) => { warned = err },
  })
  assert.equal(out.probe.reason, 'probe-failed')
  assert.ok(warned instanceof Error)
})

test('cache fresco (< 5 min): no vuelve a preguntar', async () => {
  const cached: UsageProbe = { available: true, subscriptionType: 'max', rateLimits: [], session: null, fetchedAt: new Date(1000).toISOString() }
  let called = false
  const out = await runProbe({
    cache: cached,
    cacheAt: 1000,
    probeFn: async () => { called = true; return rawOk() },
    now: 1000 + PROBE_CACHE_TTL_MS - 1,
  })
  assert.equal(called, false)
  assert.deepEqual(out.probe, cached)
})

test('cache vencido (>= 5 min): vuelve a preguntar', async () => {
  const cached: UsageProbe = { available: true, subscriptionType: 'max', rateLimits: [], session: null, fetchedAt: new Date(0).toISOString() }
  let called = false
  const out = await runProbe({
    cache: cached,
    cacheAt: 0,
    probeFn: async () => { called = true; return rawOk() },
    now: PROBE_CACHE_TTL_MS,
  })
  assert.equal(called, true)
  assert.equal(out.probe.available, true)
})

test('force: pregunta aunque el cache esté fresco', async () => {
  const cached: UsageProbe = { available: true, subscriptionType: 'max', rateLimits: [], session: null, fetchedAt: new Date(1000).toISOString() }
  let called = false
  await runProbe({
    cache: cached,
    cacheAt: 1000,
    probeFn: async () => { called = true; return rawOk() },
    force: true,
    now: 1001,
  })
  assert.equal(called, true)
})
