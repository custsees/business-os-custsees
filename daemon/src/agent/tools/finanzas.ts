import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'
import { mcFetch } from '../../mc/client.js'

function ok(body: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return { content: [{ type: 'text', text: JSON.stringify(body) }] }
}

export const addMovementTool = tool(
  'add_movement',
  'Registra un movimiento de dinero (entrada o salida). Ej: "registra un gasto de 200 en comida".',
  {
    account: z.string().describe('Nombre de la cuenta (case-insensitive)'),
    type: z.enum(['income', 'expense', 'transfer', 'loan']).describe('Tipo de movimiento'),
    amount: z.number().describe('Monto (positivo)'),
    currency: z.string().optional().describe('Moneda ISO (por defecto la de la cuenta)'),
    category: z.string().optional(),
    description: z.string().optional(),
    date: z.string().optional().describe('ISO date; por defecto hoy'),
    counter_account: z.string().optional().describe('Cuenta contraparte para transfer/loan'),
  },
  async (args) => {
    const res = await mcFetch<Record<string, unknown>>('/api/finanzas', {
      body: { action: 'add_movement', movement: args },
    })
    return ok(res.body)
  },
  { annotations: { title: 'Registrar movimiento' } },
)

export const queryFinancesTool = tool(
  'query_finances',
  'Resumen financiero (burn, ingresos, runway) para un rango. Úsalo para "¿cómo van las finanzas?".',
  {
    range: z.enum(['30d', '3m', '6m', '12m']).optional(),
  },
  async (args) => {
    const q = args.range ? `?range=${args.range}` : ''
    const res = await mcFetch<Record<string, unknown>>(`/api/finanzas${q}`, { method: 'GET' })
    return ok(res.body)
  },
  { annotations: { title: 'Consultar finanzas', readOnlyHint: true } },
)
