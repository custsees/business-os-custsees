// Núcleo puro de usage-watch — deliberadamente SIN import de config.js ni de
// usage-watch-state.ts (mismo patrón que model-discovery-core.ts /
// usage-probe-core.ts): usage-watch.test.ts prueba el cruce de umbral y el
// anti-spam con un WatchState en memoria, sin tocar disco ni env.

export type WatchState = Record<string, boolean>

export interface WindowUtilization {
  window: string
  utilization: number | null
}

export interface CheckThresholdsInput {
  state: WatchState
  windows: WindowUtilization[]
  thresholdPct: number
}

export interface CheckThresholdsOutput {
  newState: WatchState
  /** Ventanas que cruzan el umbral en ESTE chequeo y no se habían avisado antes. */
  toAlert: WindowUtilization[]
}

/**
 * Compara cada ventana contra el umbral. Reglas (PRP 27 §7):
 * - Cruza y no estaba avisada ⇒ se marca avisada y entra a `toAlert`.
 * - Ya estaba avisada y sigue cruzando ⇒ no se re-avisa (silencio, no repetir cada 30 min).
 * - Baja del umbral ⇒ se desarma (la próxima vez que cruce, avisa de nuevo).
 */
export function checkThresholds(input: CheckThresholdsInput): CheckThresholdsOutput {
  const newState: WatchState = { ...input.state }
  const toAlert: WindowUtilization[] = []
  for (const w of input.windows) {
    const crossed = w.utilization !== null && w.utilization >= input.thresholdPct
    const alreadyAlerted = !!newState[w.window]
    if (crossed && !alreadyAlerted) {
      newState[w.window] = true
      toAlert.push(w)
    } else if (!crossed && alreadyAlerted) {
      newState[w.window] = false
    }
  }
  return { newState, toAlert }
}

export type RateLimitStatus = 'allowed' | 'allowed_warning' | 'rejected'

export interface CheckImmediateInput {
  state: WatchState
  /** rateLimitType del evento, o 'unknown' si el SDK no lo trae. */
  key: string
  status: RateLimitStatus
}

export interface CheckImmediateOutput {
  newState: WatchState
  shouldAlert: boolean
}

/**
 * Reacción a un rate_limit_event puntual — independiente del chequeo
 * periódico, pero comparte el mismo espacio de claves de WatchState (una vez
 * avisado por cualquiera de las dos vías, la otra no vuelve a avisar hasta
 * que el propio SDK reporte 'allowed' de nuevo para esa clave — ver
 * resetOnAllowed).
 */
export function checkImmediateEvent(input: CheckImmediateInput): CheckImmediateOutput {
  if (input.status === 'allowed') {
    if (!input.state[input.key]) return { newState: input.state, shouldAlert: false }
    return { newState: { ...input.state, [input.key]: false }, shouldAlert: false }
  }
  if (input.state[input.key]) return { newState: input.state, shouldAlert: false }
  return { newState: { ...input.state, [input.key]: true }, shouldAlert: true }
}

/**
 * SDKRateLimitInfo.resetsAt (from the push `rate_limit_event`) is Unix epoch
 * SECONDS — unlike UsageProbe.rateLimits[].resetsAt (from the polled
 * usage-probe), which is already milliseconds after Date.parse()-ing the
 * SDK's ISO 8601 `resets_at` string. Feeding seconds straight into
 * `new Date()` silently produces a date near 1970 instead of erroring.
 */
export function pushEventResetsAtMs(resetsAt: number | null | undefined): number | null {
  return typeof resetsAt === 'number' ? resetsAt * 1000 : null
}

/** Formatea el mensaje de Telegram. `resetsAtMs` debe venir YA en milisegundos (ver pushEventResetsAtMs). */
export function formatUsageAlert(window: string, utilization: number | null, resetsAtMs: number | null): string {
  const pct = utilization !== null ? `${Math.round(utilization)}%` : '?'
  const reset = resetsAtMs !== null ? ` — resetea ${new Date(resetsAtMs).toISOString()}` : ''
  return `⚠️ **Cupo alto**: la ventana \`${window}\` está en ${pct}${reset}.`
}
