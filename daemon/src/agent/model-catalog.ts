import { CURATED_MODELS, type ModelEntry } from './models.js'
import { peekDiscovery, ensureDiscovery, type DiscoveredModel, type DiscoveryResult } from './model-discovery.js'

// La fusión curado + descubierto (PRP 26 §3) — el corazón de este PRP. Vive
// separado de model-discovery.ts (que solo sabe hablarle a la red) y de
// models.ts (que solo declara el curado) para que la regla de "qué entra al
// picker" se pueda leer y probar en un solo lugar.

export interface DiscoverySummary {
  /** true ⇒ se intentó preguntarle a Anthropic (con éxito o con error). false ⇒ nunca se intentó (sin API key). */
  ran: boolean
  error: string | null
  fetchedAt: string | null
  /** Cuántos modelos entraron al catálogo únicamente por descubrimiento (no estaban curados). */
  newCount: number
}

export interface ResolvedCatalog {
  models: ModelEntry[]
  discovery: DiscoverySummary
}

/** Un id descubierto "parece" no soportar effort si su propio nombre lo delata — heurística, no un hecho verificado. */
function inferSupportsEffort(id: string): boolean {
  return !id.toLowerCase().includes('haiku')
}

/**
 * Mezcla lo curado con lo descubierto. Regla (ver PRP 26 §3):
 * 1. Lo curado va primero, en su orden, tal cual.
 * 2. Se descarta de lo descubierto cualquier id que ya esté curado.
 * 3. De lo que queda, solo entra lo con `createdAt` más nuevo que el
 *    `createdAt` más nuevo entre los curados que la API sí reconoció.
 * 4. Eso se anexa al final, más nuevo primero, marcado `origin: 'discovered'`.
 *
 * Sin una fecha de referencia (ningún curado apareció en lo descubierto —
 * p.ej. porque el descubrimiento no ha corrido) NO se anexa nada: es la
 * opción segura frente al vertedero de modelos viejos, documentada como tal.
 */
export function mergeCatalog(curated: ModelEntry[], discovered: DiscoveredModel[]): { models: ModelEntry[]; newCount: number } {
  const curatedIds = new Set(curated.map((m) => m.value))
  const discoveredById = new Map(discovered.map((m) => [m.id, m] as const))

  let newestCuratedMs = -Infinity
  for (const c of curated) {
    const match = discoveredById.get(c.value)
    if (!match?.createdAt) continue
    const ms = Date.parse(match.createdAt)
    if (!Number.isNaN(ms) && ms > newestCuratedMs) newestCuratedMs = ms
  }

  const candidates = newestCuratedMs === -Infinity
    ? []
    : discovered
        .filter((d) => !curatedIds.has(d.id))
        .map((d) => ({ ...d, ms: Date.parse(d.createdAt) }))
        .filter((d) => !Number.isNaN(d.ms) && d.ms > newestCuratedMs)
        .sort((a, b) => b.ms - a.ms)

  const discoveredEntries: ModelEntry[] = candidates.map((d) => ({
    value: d.id,
    displayName: d.displayName,
    supportsEffort: inferSupportsEffort(d.id),
    origin: 'discovered',
  }))

  return { models: [...curated, ...discoveredEntries], newCount: discoveredEntries.length }
}

function toSummary(discovery: DiscoveryResult, newCount: number): DiscoverySummary {
  return {
    ran: discovery.fetchedAt !== null,
    error: discovery.error,
    fetchedAt: discovery.fetchedAt,
    newCount,
  }
}

/**
 * Lectura SÍNCRONA — no dispara red, usa lo último cacheado por
 * model-discovery.ts. La consumen los comandos inline (`/model`, `resolveModel`)
 * para nunca bloquear un turno de chat con una llamada HTTP.
 */
export function getModelCatalogSync(): ResolvedCatalog {
  const discovery = peekDiscovery()
  const { models, newCount } = mergeCatalog(CURATED_MODELS, discovery.models)
  return { models, discovery: toSummary(discovery, newCount) }
}

/**
 * Refresca el descubrimiento si hace falta (ver ensureDiscovery — respeta el
 * cache de 6h salvo `force`) y devuelve el catálogo ya fusionado. La usan las
 * rutas HTTP (`/models`, `/agents/config`, `/models/refresh`) — no es el
 * camino caliente de un turno, así que aquí sí es correcto esperar la red.
 */
export async function getModelCatalogFresh(opts: { force?: boolean } = {}): Promise<ResolvedCatalog> {
  const discovery = await ensureDiscovery(opts)
  const { models, newCount } = mergeCatalog(CURATED_MODELS, discovery.models)
  return { models, discovery: toSummary(discovery, newCount) }
}
