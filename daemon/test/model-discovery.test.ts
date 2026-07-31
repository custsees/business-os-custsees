import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runDiscovery, CACHE_TTL_MS, FAILURE_BACKOFF_MS, type DiscoveryResult, type AnthropicModelsPage } from '../src/agent/model-discovery-core.js'

const emptyCache: DiscoveryResult = { models: [], error: null, fetchedAt: null }

function page(ids: string[], hasMore = false): AnthropicModelsPage {
  return {
    data: ids.map((id) => ({ type: 'model', id, display_name: id, created_at: '2026-01-01T00:00:00Z' })),
    has_more: hasMore,
    last_id: hasMore ? ids[ids.length - 1] : null,
  }
}

test('sin apiKey: no se intenta, error es no-api-key, conserva lo cacheado', async () => {
  const cached: DiscoveryResult = { models: [{ id: 'claude-opus-5', displayName: 'Opus 5', createdAt: '2026-01-01' }], error: null, fetchedAt: '2026-01-01T00:00:00Z' }
  let called = false
  const out = await runDiscovery({
    apiKey: undefined,
    fetchPage: async () => { called = true; return page([]) },
    cache: cached,
    lastAttemptAt: 0,
  })
  assert.equal(called, false)
  assert.equal(out.cache.error, 'no-api-key')
  assert.deepEqual(out.cache.models, cached.models)
  assert.equal(out.cache.fetchedAt, cached.fetchedAt)
})

test('con apiKey y cache vacío: pega a la red y puebla el cache', async () => {
  const out = await runDiscovery({
    apiKey: 'sk-test',
    fetchPage: async () => page(['claude-opus-5', 'claude-sonnet-5']),
    cache: emptyCache,
    lastAttemptAt: 0,
    now: 1_000_000,
  })
  assert.equal(out.cache.error, null)
  assert.equal(out.cache.models.length, 2)
  assert.equal(out.cache.fetchedAt, new Date(1_000_000).toISOString())
  assert.equal(out.lastAttemptAt, 1_000_000)
})

test('pagina hasta agotar has_more', async () => {
  let calls = 0
  const out = await runDiscovery({
    apiKey: 'sk-test',
    fetchPage: async (afterId) => {
      calls++
      if (afterId === null) return page(['a', 'b'], true)
      if (afterId === 'b') return page(['c'], false)
      throw new Error('no debería pedir una tercera página')
    },
    cache: emptyCache,
    lastAttemptAt: 0,
  })
  assert.equal(calls, 2)
  assert.deepEqual(out.cache.models.map((m) => m.id), ['a', 'b', 'c'])
})

test('cache fresco: no vuelve a pegarle a la red', async () => {
  const fresh: DiscoveryResult = { models: [{ id: 'x', displayName: 'x', createdAt: '2026-01-01' }], error: null, fetchedAt: new Date(1_000_000).toISOString() }
  let called = false
  const out = await runDiscovery({
    apiKey: 'sk-test',
    fetchPage: async () => { called = true; return page([]) },
    cache: fresh,
    lastAttemptAt: 1_000_000,
    now: 1_000_000 + CACHE_TTL_MS - 1,
  })
  assert.equal(called, false)
  assert.deepEqual(out.cache, fresh)
})

test('cache vencido (> 6h): vuelve a preguntar', async () => {
  const stale: DiscoveryResult = { models: [{ id: 'x', displayName: 'x', createdAt: '2026-01-01' }], error: null, fetchedAt: new Date(0).toISOString() }
  let called = false
  const out = await runDiscovery({
    apiKey: 'sk-test',
    fetchPage: async () => { called = true; return page(['y']) },
    cache: stale,
    lastAttemptAt: 0,
    now: CACHE_TTL_MS + 1,
  })
  assert.equal(called, true)
  assert.deepEqual(out.cache.models.map((m) => m.id), ['y'])
})

test('force: pega a la red aunque el cache esté fresco', async () => {
  const fresh: DiscoveryResult = { models: [], error: null, fetchedAt: new Date(1_000_000).toISOString() }
  let called = false
  await runDiscovery({
    apiKey: 'sk-test',
    fetchPage: async () => { called = true; return page(['z']) },
    cache: fresh,
    lastAttemptAt: 1_000_000,
    force: true,
    now: 1_000_000 + 1,
  })
  assert.equal(called, true)
})

test('fallo de red: no vacía los modelos previamente descubiertos, guarda el error', async () => {
  const previouslyOk: DiscoveryResult = { models: [{ id: 'claude-opus-5', displayName: 'Opus 5', createdAt: '2026-01-01' }], error: null, fetchedAt: new Date(0).toISOString() }
  let warned: unknown = null
  const out = await runDiscovery({
    apiKey: 'sk-test',
    fetchPage: async () => { throw new Error('timeout') },
    cache: previouslyOk,
    lastAttemptAt: 0,
    now: CACHE_TTL_MS + 1,
    onWarn: (err) => { warned = err },
  })
  assert.ok(warned instanceof Error)
  assert.equal(out.cache.error, 'timeout')
  assert.deepEqual(out.cache.models, previouslyOk.models)
})

test('cache con error: no reintenta antes del backoff, sí después', async () => {
  const errored: DiscoveryResult = { models: [], error: 'boom', fetchedAt: new Date(0).toISOString() }
  let calls = 0
  const first = await runDiscovery({
    apiKey: 'sk-test',
    fetchPage: async () => { calls++; return page(['a']) },
    cache: errored,
    lastAttemptAt: 0,
    now: FAILURE_BACKOFF_MS - 1,
  })
  assert.equal(calls, 0)
  assert.equal(first.cache.error, 'boom')

  const second = await runDiscovery({
    apiKey: 'sk-test',
    fetchPage: async () => { calls++; return page(['a']) },
    cache: errored,
    lastAttemptAt: 0,
    now: FAILURE_BACKOFF_MS + 1,
  })
  assert.equal(calls, 1)
  assert.equal(second.cache.error, null)
})
