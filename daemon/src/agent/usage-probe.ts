import { query, type Options } from '@anthropic-ai/claude-agent-sdk'
import { log } from '../log.js'
import { AGENT_HOME } from './engine.js'
import {
  runProbe,
  ProbeUnsupportedError,
  type UsageProbe,
  type RawProbeResult,
} from './usage-probe-core.js'

export type { UsageProbe, RateLimitWindow } from './usage-probe-core.js'

// Wrapper config/SDK-wired de la sonda de cupo (PRP 27) — la lógica de
// cache/degradación vive en usage-probe-core.ts, sin import del SDK, para que
// sus tests corran sin abrir un turno real. Este archivo solo aporta: cómo
// se pregunta de verdad.
//
// `usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET()` es un CONTROL
// REQUEST — el propio SDK documenta que esos "solo se soportan cuando se usa
// streaming input/output". Por eso el prompt es un async generator que no
// manda ningún mensaje de usuario real (nunca se le pide nada al modelo,
// solo se abre una sesión viva para alcanzar el canal de control) y se
// aborta apenas se tiene la respuesta — es el turno más barato que deja la
// sesión suficientemente "arriba" para que el control sea contestable.

async function* silentPrompt(): AsyncGenerator<never, void, unknown> {
  // Deliberadamente vacío — streaming-input mode sin mandar ningún mensaje.
}

async function fetchUsageFromSdk(): Promise<RawProbeResult> {
  const abort = new AbortController()
  const options: Options = {
    persistSession: false,
    cwd: AGENT_HOME,
    abortController: abort,
    settingSources: [],
  }
  const q = query({ prompt: silentPrompt(), options })
  try {
    // Esperar el primer mensaje (el 'system'/'init' de arranque) antes de
    // tocar el canal de control — silentPrompt() nunca manda nada más, así
    // que no hay riesgo de consumir una respuesta real del modelo aquí.
    await q.next()

    const method = (q as unknown as Record<string, unknown>).usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET
    if (typeof method !== 'function') {
      throw new ProbeUnsupportedError('usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET no existe en esta versión del SDK')
    }
    const res = await (method as () => Promise<{
      subscription_type: string | null
      rate_limits_available: boolean
      rate_limits: RawProbeResult['rate_limits']
      session: { total_cost_usd: number; model_usage: Record<string, unknown> }
    }>).call(q)

    return {
      subscription_type: res.subscription_type,
      rate_limits_available: res.rate_limits_available,
      rate_limits: res.rate_limits,
      session: { total_cost_usd: res.session.total_cost_usd, model_usage: res.session.model_usage },
    }
  } finally {
    abort.abort()
    try {
      await q.return()
    } catch {
      // best-effort — el abort ya cortó lo que importaba
    }
  }
}

let cache: UsageProbe | null = null
let cacheAt = 0

/** Consulta el cupo (cache 5 min salvo `force`) — ver runProbe() para las tres degradaciones. */
export async function probeUsage(opts: { force?: boolean } = {}): Promise<UsageProbe> {
  const out = await runProbe({
    cache,
    cacheAt,
    probeFn: fetchUsageFromSdk,
    force: opts.force,
    onWarn: (err) => log.warn({ err }, 'sonda de cupo: falló la consulta al SDK'),
  })
  cache = out.probe
  cacheAt = out.cacheAt
  return cache
}

/** Solo para tests. */
export function __resetUsageProbeCacheForTests(): void {
  cache = null
  cacheAt = 0
}
