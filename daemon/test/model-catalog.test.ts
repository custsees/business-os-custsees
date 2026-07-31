import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeCatalog } from '../src/agent/model-catalog.js'
import type { ModelEntry } from '../src/agent/models.js'
import type { DiscoveredModel } from '../src/agent/model-discovery-core.js'

const curated: ModelEntry[] = [
  { value: 'claude-opus-5', displayName: 'Opus 5', supportsEffort: true, origin: 'curated' },
  { value: 'claude-opus-4-8', displayName: 'Opus 4.8', supportsEffort: true, origin: 'curated', legacy: true },
]

test('sin descubiertos: el catálogo es exactamente lo curado', () => {
  const out = mergeCatalog(curated, [])
  assert.deepEqual(out.models, curated)
  assert.equal(out.newCount, 0)
})

test('descubierto que ya está curado: no se duplica', () => {
  const discovered: DiscoveredModel[] = [{ id: 'claude-opus-5', displayName: 'Opus 5', createdAt: '2026-06-01T00:00:00Z' }]
  const out = mergeCatalog(curated, discovered)
  assert.equal(out.models.length, curated.length)
  assert.equal(out.newCount, 0)
})

test('descubierto más nuevo que el curado más nuevo: se anexa al final', () => {
  const discovered: DiscoveredModel[] = [
    { id: 'claude-opus-5', displayName: 'Opus 5', createdAt: '2026-06-01T00:00:00Z' },
    { id: 'claude-opus-6', displayName: 'Opus 6', createdAt: '2026-09-01T00:00:00Z' },
  ]
  const out = mergeCatalog(curated, discovered)
  assert.equal(out.newCount, 1)
  assert.equal(out.models.at(-1)?.value, 'claude-opus-6')
  assert.equal(out.models.at(-1)?.origin, 'discovered')
})

test('descubierto más viejo que lo curado: NO se anexa (evita el vertedero)', () => {
  const discovered: DiscoveredModel[] = [
    { id: 'claude-opus-5', displayName: 'Opus 5', createdAt: '2026-06-01T00:00:00Z' },
    { id: 'claude-3-haiku-20240307', displayName: 'Claude 3 Haiku', createdAt: '2024-03-07T00:00:00Z' },
  ]
  const out = mergeCatalog(curated, discovered)
  assert.equal(out.newCount, 0)
  assert.equal(out.models.length, curated.length)
})

test('sin ningún curado reconocido por la API: no se anexa nada (opción segura)', () => {
  const discovered: DiscoveredModel[] = [
    { id: 'claude-opus-6', displayName: 'Opus 6', createdAt: '2026-09-01T00:00:00Z' },
  ]
  const out = mergeCatalog(curated, discovered)
  assert.equal(out.newCount, 0)
  assert.deepEqual(out.models, curated)
})

test('varios descubiertos nuevos: se ordenan más nuevo primero', () => {
  const discovered: DiscoveredModel[] = [
    { id: 'claude-opus-5', displayName: 'Opus 5', createdAt: '2026-06-01T00:00:00Z' },
    { id: 'claude-opus-6', displayName: 'Opus 6', createdAt: '2026-08-01T00:00:00Z' },
    { id: 'claude-opus-7', displayName: 'Opus 7', createdAt: '2026-10-01T00:00:00Z' },
  ]
  const out = mergeCatalog(curated, discovered)
  assert.equal(out.newCount, 2)
  assert.deepEqual(out.models.slice(-2).map((m) => m.value), ['claude-opus-7', 'claude-opus-6'])
})

test('supportsEffort inferido: false para haiku, true para el resto', () => {
  const discovered: DiscoveredModel[] = [
    { id: 'claude-opus-5', displayName: 'Opus 5', createdAt: '2026-06-01T00:00:00Z' },
    { id: 'claude-haiku-6', displayName: 'Haiku 6', createdAt: '2026-09-01T00:00:00Z' },
  ]
  const out = mergeCatalog(curated, discovered)
  const haiku = out.models.find((m) => m.value === 'claude-haiku-6')
  assert.equal(haiku?.supportsEffort, false)
})
