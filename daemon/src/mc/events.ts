import { mcFetch } from './client.js'
import { log } from '../log.js'
import { redactSecrets } from '../security.js'
import type { UsageMeta } from '../agent/translate.js'

export type RunSource = 'business-os' | 'cron'

interface EventBase {
  runId: string
  source: RunSource
  /**
   * CRÍTICO para crons: `prompt` DEBE ser el job id — /api/cron/runs une
   * conversations.prompt === jobId. Para chat es el mensaje del usuario.
   */
  prompt?: string
  agentId?: string
  /** Presente cuando este run es un sub-turno de delegate_to_agent (ver ../agent/tools/delegate.ts) — el id del agente que delegó. */
  delegatedBy?: string
  silent?: boolean
}

/** POST /api/openclaw/event con action:'start'. */
export async function reportStart(e: EventBase): Promise<void> {
  await post({ ...e, action: 'start', timestamp: new Date().toISOString() })
}

/** POST /api/openclaw/event con action:'end' (respuesta + usage). */
export async function reportEnd(e: EventBase & { response: string; usage?: UsageMeta | null }): Promise<void> {
  await post({
    ...e,
    action: 'end',
    // La respuesta se guarda en `conversations` — redacta credenciales antes.
    response: redactSecrets(e.response),
    usage: e.usage ?? undefined,
    timestamp: new Date().toISOString(),
  })
}

/** POST /api/openclaw/event con action:'error'. */
export async function reportError(e: EventBase & { error: string }): Promise<void> {
  await post({ ...e, action: 'error', error: e.error, timestamp: new Date().toISOString() })
}

async function post(payload: Record<string, unknown>): Promise<void> {
  const res = await mcFetch('/api/openclaw/event', { body: payload, timeoutMs: 10_000 })
  if (!res.ok) {
    log.warn({ status: res.status, runId: payload.runId, action: payload.action, body: res.body }, 'openclaw/event no aceptado')
  }
}
