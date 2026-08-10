import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'

function ok(body: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return { content: [{ type: 'text', text: JSON.stringify(body) }] }
}

export const createCronTool = tool(
  'create_cron',
  'Crea un cron: un prompt que corre en un horario fijo, opcionalmente entregado por Telegram. Úsalo cuando el usuario pida algo recurrente ("cada lunes", "el día 8 de cada mes").',
  {
    id: z.string().min(1).regex(/^[a-z0-9-]+$/, 'usa minúsculas, números y guiones'),
    label: z.string().optional(),
    schedule: z.string().min(1).describe('Expresión cron de 5 campos'),
    prompt: z.string().min(1),
    agentId: z.string().optional().describe('Agente que corre este job — ausente usa el agente por defecto'),
    telegram: z.boolean().optional().describe('true = enviar el resultado por Telegram a los destinatarios configurados por defecto'),
    silent: z.boolean().optional(),
  },
  async (args) => {
    const { scheduler } = await import('../../scheduler/scheduler.js')
    const result = scheduler.create({
      id: args.id,
      label: args.label,
      schedule: args.schedule,
      prompt: args.prompt,
      agentId: args.agentId,
      telegram: args.telegram,
      silent: args.silent,
    })
    return result.ok
      ? ok({ ok: true, id: args.id })
      : ok({ ok: false, error: result.error })
  },
  { annotations: { title: 'Crear cron' } },
)
