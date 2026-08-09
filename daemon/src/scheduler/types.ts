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
  /**
   * Modo de autonomía al que pertenece este job (autonomy-family-mode
   * PRP 06). Ausente ⇒ corre en todos los modos — la misma regla de
   * carry-over que agent_fleet_config.mode, y por lo que ningún job
   * existente necesita este campo: los 5 crons de hoy no lo traen y por lo
   * tanto siguen corriendo en ambos modos sin cambio alguno. El scheduler
   * lo revisa contra registry.getActiveAutonomyMode() antes de programar
   * la instancia de croner — nunca borra ni reescribe el job, solo se
   * salta el schedule() cuando no coincide.
   */
  mode: z.enum(['business', 'family']).optional(),
  category: z.string().optional(),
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

/**
 * Predicado puro de scheduler.ts's shouldSchedule() (autonomy-family-mode
 * PRP 06), extraído para poder probarlo sin instanciar Scheduler (que trae
 * fs/croner/registry consigo). `jobMode` ausente ⇒ siempre true — la regla
 * de carry-over.
 */
export function matchesAutonomyMode(jobMode: 'business' | 'family' | undefined, activeMode: 'business' | 'family'): boolean {
  return jobMode === undefined || jobMode === activeMode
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
  /** Categoría o tema para organización del fleet — ver PRP 05. */
  category: z.string().optional(),
  /** Modo de autonomía al que pertenece este job — ver cronJobSchema.mode arriba. Ausente ⇒ todos los modos. */
  mode?: 'business' | 'family'
}
