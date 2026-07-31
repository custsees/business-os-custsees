// Núcleo puro del descubrimiento de modelos — deliberadamente SIN import de
// config.js (mismo motivo que registry-core.ts: así model-discovery.test.ts
// prueba el cache/backoff/paginación sin necesitar el entorno completo del
// daemon). model-discovery.ts es el wrapper delgado que sí lee config.js
// (la API key) y mantiene el estado mutable entre llamadas.

export interface DiscoveredModel {
  id: string
  displayName: string
  createdAt: string
}

export interface DiscoveryResult {
  models: DiscoveredModel[]
  /** null = se pudo preguntar (con o sin resultados nuevos). No-null = por qué no se pudo. */
  error: string | null
  /** Cuándo se completó (con éxito o error) la última consulta real a la red. null = nunca se ha intentado. */
  fetchedAt: string | null
}

export const CACHE_TTL_MS = 6 * 60 * 60 * 1000 // 6h
export const FAILURE_BACKOFF_MS = 60 * 1000 // un fallo no se cachea 6h — se reintenta al minuto
export const REQUEST_TIMEOUT_MS = 5_000
export const MAX_PAGES = 3

export interface AnthropicModelsPage {
  data: { type: string; id: string; display_name?: string; created_at?: string }[]
  has_more?: boolean
  last_id?: string | null
}

export type FetchPage = (afterId: string | null) => Promise<AnthropicModelsPage>

export async function fetchAllModels(fetchPage: FetchPage): Promise<DiscoveredModel[]> {
  const all: DiscoveredModel[] = []
  let afterId: string | null = null
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await fetchPage(afterId)
    for (const m of data.data) {
      all.push({ id: m.id, displayName: m.display_name ?? m.id, createdAt: m.created_at ?? '' })
    }
    if (!data.has_more || !data.last_id) break
    afterId = data.last_id
  }
  return all
}

export interface RunDiscoveryInput {
  apiKey: string | undefined
  fetchPage: FetchPage
  cache: DiscoveryResult
  lastAttemptAt: number
  force?: boolean
  now?: number
  onWarn?: (err: unknown) => void
}

export interface RunDiscoveryOutput {
  cache: DiscoveryResult
  lastAttemptAt: number
}

/**
 * Decide si hay que preguntarle a la red y, si sí, hace la paginación
 * completa y actualiza el cache. Pura respecto al reloj/red: todo lo
 * externo entra por `input` para que se pueda probar determinísticamente.
 *
 * Reglas (ver PRP 26 §2):
 * - Sin apiKey ⇒ ni se intenta (`error: 'no-api-key'`), conserva lo que hubiera cacheado.
 * - Cache fresco (< CACHE_TTL_MS y sin error) ⇒ se devuelve tal cual, sin red.
 * - Cache con error ⇒ se reintenta solo pasado FAILURE_BACKOFF_MS (nunca antes).
 * - Un fallo nuevo NUNCA vacía los modelos ya descubiertos anteriormente.
 */
export async function runDiscovery(input: RunDiscoveryInput): Promise<RunDiscoveryOutput> {
  const now = input.now ?? Date.now()

  if (!input.apiKey) {
    return {
      cache: { models: input.cache.models, error: 'no-api-key', fetchedAt: input.cache.fetchedAt },
      lastAttemptAt: input.lastAttemptAt,
    }
  }

  const cacheAge = input.cache.fetchedAt ? now - Date.parse(input.cache.fetchedAt) : Infinity
  const isFresh = input.cache.error === null && cacheAge < CACHE_TTL_MS
  const backoffElapsed = now - input.lastAttemptAt > FAILURE_BACKOFF_MS

  if (!input.force && isFresh) {
    return { cache: input.cache, lastAttemptAt: input.lastAttemptAt }
  }
  if (!input.force && input.cache.error !== null && !backoffElapsed) {
    return { cache: input.cache, lastAttemptAt: input.lastAttemptAt }
  }

  try {
    const models = await fetchAllModels(input.fetchPage)
    return {
      cache: { models, error: null, fetchedAt: new Date(now).toISOString() },
      lastAttemptAt: now,
    }
  } catch (err) {
    input.onWarn?.(err)
    return {
      cache: {
        models: input.cache.models,
        error: err instanceof Error ? err.message : String(err),
        fetchedAt: new Date(now).toISOString(),
      },
      lastAttemptAt: now,
    }
  }
}
