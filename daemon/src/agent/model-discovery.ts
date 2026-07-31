import { log } from '../log.js'
import { config } from '../config.js'
import {
  runDiscovery,
  type DiscoveryResult,
  type AnthropicModelsPage,
  REQUEST_TIMEOUT_MS,
} from './model-discovery-core.js'

export type { DiscoveredModel, DiscoveryResult } from './model-discovery-core.js'

// Wrapper config-wired del descubrimiento (PRP 26) — la lógica pura vive en
// model-discovery-core.ts, sin import de config.js, para que sus tests corran
// sin el entorno completo del daemon (mismo patrón que registry-core.ts).
// Este archivo solo aporta: de dónde sale la API key, cómo se pega a la red
// de verdad, y dónde vive el estado mutable entre llamadas.

const ANTHROPIC_MODELS_URL = 'https://api.anthropic.com/v1/models'
const ANTHROPIC_VERSION = '2023-06-01'

async function fetchPage(afterId: string | null): Promise<AnthropicModelsPage> {
  const url = new URL(ANTHROPIC_MODELS_URL)
  url.searchParams.set('limit', '100')
  if (afterId) url.searchParams.set('after_id', afterId)
  const res = await fetch(url, {
    headers: {
      'x-api-key': config.ANTHROPIC_API_KEY ?? '',
      'anthropic-version': ANTHROPIC_VERSION,
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!res.ok) {
    throw new Error(`Anthropic /v1/models respondió ${res.status}`)
  }
  return (await res.json()) as AnthropicModelsPage
}

let cache: DiscoveryResult = { models: [], error: null, fetchedAt: null }
let lastAttemptAt = 0

/**
 * Lectura SÍNCRONA de lo último cacheado, sin disparar red. La usan
 * commands.ts (resolveModel, /model) para no bloquear un turno de chat con
 * una llamada HTTP — el catálogo fusionado que ven los comandos inline es
 * "lo que se supo la última vez que alguien preguntó", nunca en vivo.
 */
export function peekDiscovery(): DiscoveryResult {
  return cache
}

/** Refresca si el cache está vencido (o `force`) — ver runDiscovery() para las reglas exactas. */
export async function ensureDiscovery(opts: { force?: boolean } = {}): Promise<DiscoveryResult> {
  const out = await runDiscovery({
    apiKey: config.ANTHROPIC_API_KEY,
    fetchPage,
    cache,
    lastAttemptAt,
    force: opts.force,
    onWarn: (err) => log.warn({ err }, 'descubrimiento de modelos: Anthropic /v1/models falló — se sirve el catálogo curado'),
  })
  cache = out.cache
  lastAttemptAt = out.lastAttemptAt
  return cache
}

/** Solo para tests: resetea el estado en memoria entre casos. */
export function __resetDiscoveryCacheForTests(): void {
  cache = { models: [], error: null, fetchedAt: null }
  lastAttemptAt = 0
}
