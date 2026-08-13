import { runTurn } from '../agent/engine.js'
import { reportStart, reportEnd, reportError } from '../mc/events.js'
import { cronState } from './state.js'
import { log } from '../log.js'
import { registry } from '../agent/registry.js'
import { telegramChannel } from '../channels/telegram/bot.js'
import { telegramDestinations, type CronJobConfig } from './types.js'

// Guarda anti-solape: un job que sigue corriendo no dispara su siguiente fire.
const running = new Set<string>()

export function isRunning(id: string): boolean {
  return running.has(id)
}

/**
 * Envía el resultado (o error) a cada destino de Telegram del job (DMs del
 * allowlist y/o grupos/forum topics — ver telegramDestinations). El destino
 * explícito reemplaza el broadcast; ambos comparten sendTo (chunking + HTML).
 * Fire-and-forget: nunca debe bloquear ni fallar el resto del run -- un
 * outage de Telegram no debe afectar el reporte a conversations/push.
 */
function maybeSendTelegram(job: CronJobConfig, text: string, isError: boolean): void {
  const destinations = telegramDestinations(job)
  if (destinations.length === 0) return
  // sendTo/broadcastToAllowed convierten markdown ligero -> HTML de Telegram
  // -- usar **negritas** aquí, nunca HTML crudo (se escaparía literal, ver
  // format.ts's escapeHtml).
  const body = isError ? `⚠️ **${job.label ?? job.id}** falló:\n\n${text}` : text
  for (const dest of destinations) {
    const send = dest === 'allowlist'
      ? telegramChannel.broadcastToAllowed(body)
      : telegramChannel.sendTo(dest.chatId, body, { threadId: dest.threadId })
    void Promise.resolve(send).catch((err) => log.warn({ err, jobId: job.id, dest }, 'envío a telegram falló'))
  }
}

/**
 * Ejecuta un cron como turno EFÍMERO del agente y reporta al run bus con
 * source:'cron' y prompt: jobId (clave de unión del historial). Honra `silent`.
 * Sin `job.agentId`: corre bajo el agente por defecto (ver ../agent/registry.ts).
 */
export async function runJob(job: CronJobConfig): Promise<void> {
  if (running.has(job.id)) {
    log.warn({ jobId: job.id }, 'cron aún corriendo — se salta este disparo')
    return
  }
  running.add(job.id)
  const runId = `${job.id}-${Date.now()}`
  const agentId = registry.resolve(job.agentId).id
  log.info({ jobId: job.id, runId, agentId }, 'cron run start')
  // prompt DEBE ser el jobId — /api/cron/runs une conversations.prompt === jobId.
  await reportStart({ runId, source: 'cron', prompt: job.id, silent: job.silent, agentId })

  try {
    const result = await runTurn({
      chatKey: `cron-${job.id}`,
      message: job.prompt,
      effort: job.effort,
      agentId,
      ephemeral: true,
      actionContext: { source: 'cron', actor: { kind: 'system', reason: 'cron' } },
      onEvent: () => {},
    })
    if (result.errored) {
      cronState.update(job.id, { lastRun: new Date().toISOString(), lastStatus: 'error', lastResult: result.text || 'error' })
      await reportError({ runId, source: 'cron', prompt: job.id, error: result.text || 'error', silent: job.silent, agentId })
      maybeSendTelegram(job, result.text || 'error', true)
    } else {
      cronState.update(job.id, { lastRun: new Date().toISOString(), lastStatus: 'ok', lastResult: result.text.slice(0, 500) })
      await reportEnd({ runId, source: 'cron', prompt: job.id, response: result.text, usage: result.usage, silent: job.silent, agentId })
      maybeSendTelegram(job, result.text, false)
    }
    log.info({ jobId: job.id, runId, errored: result.errored }, 'cron run end')
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    cronState.update(job.id, { lastRun: new Date().toISOString(), lastStatus: 'error', lastResult: msg })
    await reportError({ runId, source: 'cron', prompt: job.id, error: msg, silent: job.silent, agentId })
    maybeSendTelegram(job, msg, true)
    log.error({ err, jobId: job.id }, 'cron run failed')
  } finally {
    running.delete(job.id)
  }
}
