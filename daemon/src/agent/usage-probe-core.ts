// Núcleo puro de la sonda de cupo — deliberadamente SIN import del SDK ni de
// config.js (mismo patrón que registry-core.ts / model-discovery-core.ts):
// usage-probe.test.ts prueba el cache/degradaciones inyectando un `probeFn`
// falso, sin necesitar el entorno completo del daemon ni una llave real.

export interface RateLimitWindow {
  /** 'five_hour' | 'seven_day' | 'seven_day_opus' | 'seven_day_sonnet' | 'seven_day_oauth_apps' | el display_name de un model_scoped. */
  window: string
  utilization: number | null
  resetsAt: string | null
}

export interface UsageProbeSession {
  totalCostUsd: number
  /** Record<modelId, ModelUsage> del SDK — se pasa tal cual, la agregación por modelo vive en /api/deck/usage. */
  modelUsage: Record<string, unknown>
}

export interface UsageProbe {
  /** false ⇒ no hay dato de cupo que mostrar (ver `reason`). Nunca implica "cupo en 0". */
  available: boolean
  /**
   * 'no-subscription' = esta instalación no usa un plan con cupo (API key/Bedrock/Vertex) — NO es un error.
   * 'sdk-unsupported' = el método experimental del SDK no existe o cambió de forma.
   * 'probe-failed' = falló la consulta (red, turno abortado, etc.) — reintentable.
   */
  reason?: 'no-subscription' | 'sdk-unsupported' | 'probe-failed'
  subscriptionType: string | null
  rateLimits: RateLimitWindow[]
  /** Costo-equivalente + uso por modelo de ESTA sonda (turno efímero) — no es el consumo histórico, que vive en Supabase. null solo si la sonda falló del todo. */
  session: UsageProbeSession | null
  fetchedAt: string
}

export const PROBE_CACHE_TTL_MS = 5 * 60 * 1000

const FIXED_WINDOW_KEYS = ['five_hour', 'seven_day', 'seven_day_oauth_apps', 'seven_day_opus', 'seven_day_sonnet'] as const

export interface RawProbeRateLimits {
  five_hour?: { utilization: number | null; resets_at: string | null } | null
  seven_day?: { utilization: number | null; resets_at: string | null } | null
  seven_day_oauth_apps?: { utilization: number | null; resets_at: string | null } | null
  seven_day_opus?: { utilization: number | null; resets_at: string | null } | null
  seven_day_sonnet?: { utilization: number | null; resets_at: string | null } | null
  model_scoped?: { display_name: string; utilization: number | null; resets_at: string | null }[]
}

export interface RawProbeResult {
  subscription_type: string | null
  rate_limits_available: boolean
  rate_limits: RawProbeRateLimits | null
  session: { total_cost_usd: number; model_usage: Record<string, unknown> }
}

export type ProbeFn = () => Promise<RawProbeResult>

/** Se lanza desde el `probeFn` inyectado cuando el método del SDK no existe/cambió de forma — distinto de un fallo de red. */
export class ProbeUnsupportedError extends Error {}

function flattenWindows(raw: RawProbeRateLimits | null): RateLimitWindow[] {
  if (!raw) return []
  const windows: RateLimitWindow[] = []
  for (const key of FIXED_WINDOW_KEYS) {
    const w = raw[key]
    if (w) windows.push({ window: key, utilization: w.utilization, resetsAt: w.resets_at })
  }
  for (const m of raw.model_scoped ?? []) {
    windows.push({ window: m.display_name, utilization: m.utilization, resetsAt: m.resets_at })
  }
  return windows
}

export interface RunProbeInput {
  cache: UsageProbe | null
  cacheAt: number
  probeFn: ProbeFn
  force?: boolean
  now?: number
  onWarn?: (err: unknown) => void
}

export interface RunProbeOutput {
  probe: UsageProbe
  cacheAt: number
}

/**
 * Decide si hace falta preguntar (cache de 5 min salvo `force`) y, si sí,
 * llama `probeFn` y traduce el resultado a las tres degradaciones posibles.
 * Nunca lanza — un fallo de la sonda es un `UsageProbe` con `available:
 * false`, no una excepción que tumbe la ruta que la llama.
 */
export async function runProbe(input: RunProbeInput): Promise<RunProbeOutput> {
  const now = input.now ?? Date.now()
  const isFresh = input.cache !== null && now - input.cacheAt < PROBE_CACHE_TTL_MS
  if (!input.force && isFresh) {
    return { probe: input.cache!, cacheAt: input.cacheAt }
  }

  const fetchedAt = new Date(now).toISOString()
  try {
    const raw = await input.probeFn()
    if (!raw.rate_limits_available) {
      return {
        probe: {
          available: false,
          reason: 'no-subscription',
          subscriptionType: raw.subscription_type,
          rateLimits: [],
          session: { totalCostUsd: raw.session.total_cost_usd, modelUsage: raw.session.model_usage },
          fetchedAt,
        },
        cacheAt: now,
      }
    }
    return {
      probe: {
        available: true,
        subscriptionType: raw.subscription_type,
        rateLimits: flattenWindows(raw.rate_limits),
        session: { totalCostUsd: raw.session.total_cost_usd, modelUsage: raw.session.model_usage },
        fetchedAt,
      },
      cacheAt: now,
    }
  } catch (err) {
    input.onWarn?.(err)
    const reason = err instanceof ProbeUnsupportedError ? 'sdk-unsupported' : 'probe-failed'
    return {
      probe: { available: false, reason, subscriptionType: null, rateLimits: [], session: null, fetchedAt },
      cacheAt: now,
    }
  }
}
