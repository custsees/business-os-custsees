import { config } from '../config.js'
import { log } from '../log.js'
import { probeUsage } from './usage-probe.js'
import { onRateLimitEvent, type RateLimitEventRecord } from './rate-limit-store.js'
import { usageWatchState } from './usage-watch-state.js'
import { checkThresholds, checkImmediateEvent } from './usage-watch-core.js'
import { telegramChannel } from '../channels/telegram/bot.js'

// Aviso de cupo por Telegram (PRP 27) — deliberadamente NO es un cron job del
// scheduler: todo job del scheduler corre un turno de agente vía runTurn()
// (ver scheduler/run-job.ts), y esto necesita comparación numérica exacta +
// estado anti-spam determinista, algo que un prompt de LLM no puede
// garantizar de forma confiable entre corridas efímeras sin memoria. Es un
// timer interno más, mismo idiom que AGENTS_CONFIG_REFRESH_MS en registry.ts.

const CHECK_INTERVAL_MS = 30 * 60 * 1000

function alertText(window: string, utilization: number | null, resetsAt: number | null): string {
  const pct = utilization !== null ? `${Math.round(utilization)}%` : '?'
  const reset = resetsAt ? ` — resetea ${new Date(resetsAt).toISOString()}` : ''
  return `⚠️ **Cupo alto**: la ventana \`${window}\` está en ${pct}${reset}.`
}

function sendAlert(window: string, utilization: number | null, resetsAt: number | null): void {
  void telegramChannel.broadcastToAllowed(alertText(window, utilization, resetsAt))
    .catch((err) => log.warn({ err, window }, 'usage-watch: no se pudo enviar el aviso de cupo por Telegram'))
}

/** Chequeo periódico: compara cada ventana contra USAGE_ALERT_THRESHOLD. */
async function runPeriodicCheck(): Promise<void> {
  const probe = await probeUsage()
  if (!probe.available) return

  const out = checkThresholds({
    state: usageWatchState.snapshot(),
    windows: probe.rateLimits.map((w) => ({ window: w.window, utilization: w.utilization })),
    thresholdPct: config.USAGE_ALERT_THRESHOLD,
  })
  usageWatchState.replace(out.newState)
  for (const w of out.toAlert) {
    const original = probe.rateLimits.find((r) => r.window === w.window)
    sendAlert(w.window, w.utilization, original?.resetsAt ? Date.parse(original.resetsAt) : null)
  }
}

/** Reacción inmediata a un rate_limit_event con status distinto de 'allowed' — no espera el chequeo de 30 min. */
function handleImmediateEvent(record: RateLimitEventRecord): void {
  const key = record.info.rateLimitType ?? 'unknown'
  const out = checkImmediateEvent({ state: usageWatchState.snapshot(), key, status: record.info.status })
  usageWatchState.replace(out.newState)
  if (out.shouldAlert) {
    sendAlert(key, record.info.utilization ?? null, record.info.resetsAt ?? null)
  }
}

let timer: ReturnType<typeof setInterval> | undefined
let unsubscribe: (() => void) | undefined

export function startUsageWatch(): void {
  unsubscribe = onRateLimitEvent(handleImmediateEvent)
  if (timer) clearInterval(timer)
  timer = setInterval(() => { void runPeriodicCheck() }, CHECK_INTERVAL_MS)
  timer.unref?.()
  void runPeriodicCheck()
}

export function stopUsageWatch(): void {
  if (timer) clearInterval(timer)
  timer = undefined
  unsubscribe?.()
  unsubscribe = undefined
}
