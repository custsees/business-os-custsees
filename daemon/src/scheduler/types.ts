import { z } from 'zod'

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
  /** Si true, el resultado (o error) del run se envía por Telegram a TELEGRAM_ALLOWED_USER_IDS (ver run-job.ts). */
  telegram: z.boolean().optional().default(false),
})

export type CronJobConfig = z.infer<typeof cronJobSchema>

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
}
