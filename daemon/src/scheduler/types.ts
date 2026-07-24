import { z } from 'zod'

/**
 * Un destino de grupo/supergrupo de Telegram. `chatId` es el id numérico como
 * string ("-1004328014268" para supergrupos, siempre negativo). `threadId` es
 * el `message_thread_id` de un forum topic — ausente ⇒ el chat principal del
 * grupo. Se valida numérico a propósito: nunca un `@channelusername` ni una URL.
 */
export const telegramTargetSchema = z.object({
  chatId: z.string().regex(/^-?\d+$/, 'chat id debe ser numérico (p.ej. "-1004328014268")'),
  threadId: z.number().int().positive().optional(),
})

export type TelegramTarget = z.infer<typeof telegramTargetSchema>
/** 'allowlist' = DM a cada TELEGRAM_ALLOWED_USER_IDS; un target = un grupo/topic. */
export type TelegramDestination = 'allowlist' | TelegramTarget

/**
 * Config de entrega por Telegram de un job. Retro-compatible:
 * - `false`/ausente ⇒ sin envío
 * - `true` ⇒ broadcast a los DMs del allowlist (comportamiento legacy)
 * - un objeto target ⇒ ese grupo/topic
 * - un array ⇒ mezcla explícita ('allowlist' y/o targets)
 * El destino explícito REEMPLAZA el broadcast (no hay doble entrega implícita).
 */
export const telegramConfigSchema = z.union([
  z.boolean(),
  telegramTargetSchema,
  z.array(z.union([z.literal('allowlist'), telegramTargetSchema])).min(1),
])

export const cronJobSchema = z.object({
  id: z.string().min(1),
  label: z.string().optional(),
  schedule: z.string().min(1).describe('Expresión cron (5 campos)'),
  prompt: z.string().min(1).describe('Instrucción para el agente'),
  silent: z.boolean().optional().default(false),
  enabled: z.boolean().optional().default(true),
  model: z.string().optional(),
  effort: z.string().optional(),
  timeoutMs: z.number().optional(),
  /** Agente del registro (ver ../agent/registry.ts) que corre este job. Ausente ⇒ el agente por defecto. */
  agentId: z.string().optional(),
  /** Entrega del resultado (o error) por Telegram — ver telegramConfigSchema y run-job.ts. */
  telegram: telegramConfigSchema.optional().default(false),
})

export type CronJobConfig = z.infer<typeof cronJobSchema>

/**
 * Normaliza el campo `telegram` (unión legacy/objeto/array) a una lista plana
 * de destinos. Fuente única de verdad usada por run-job.ts (entrega) y
 * scheduler.list() (exposición al UI, que nunca ve la unión cruda).
 */
export function telegramDestinations(job: Pick<CronJobConfig, 'telegram'>): TelegramDestination[] {
  const t = job.telegram
  if (t === undefined || t === false) return []
  if (t === true) return ['allowlist']
  if (Array.isArray(t)) return t
  return [t]
}

export interface CronJobState {
  paused: boolean
  lastRun: string | null
  lastStatus: 'ok' | 'error' | null
  lastResult: string | null
}

export interface ScheduleTask {
  id: string
  schedule: string
  next_run: string | null
  last_run: string | null
  last_result: string | null
  status: 'active' | 'paused' | 'running'
  label?: string
  prompt: string
  /** Destinos de Telegram ya normalizados (la UI nunca recibe la unión cruda). */
  telegram: TelegramDestination[]
  /** Agente del registro que corre este job (ver ../agent/registry.ts). Ausente ⇒ el agente por defecto. */
  agentId?: string
}
