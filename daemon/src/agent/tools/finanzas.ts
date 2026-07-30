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

export const addSnapshotTool = tool(
  'add_snapshot',
  'Registra un CIERRE: los saldos de las cuentas en una fecha. Es la ÚNICA vía por la que '
  + 'patrimonio neto, deuda total e inversiones aparecen en la app — sin un cierre esas '
  + 'pantallas salen vacías aunque el ledger tenga movimientos. IMPORTANTE: incluye TODAS '
  + 'las cuentas con saldo, no solo unas cuantas — una cuenta ausente se computa como si no '
  + 'existiera y el patrimonio queda subestimado. Confirma los saldos con el dueño antes de '
  + 'llamarla; no adivines un número.',
  {
    snapshot_date: z.string().optional().describe('YYYY-MM-DD; por defecto hoy en FINANCE_TZ.'),
    balances: z.array(z.object({
      account: z.string().describe('Nombre exacto de una cuenta existente (case-insensitive).'),
      balance: z.number().describe('Saldo. En cuentas de DEUDA es el monto que se DEBE, en positivo.'),
      currency: z.string().optional().describe('Por defecto la moneda de la cuenta.'),
    })).describe('Un renglón por cuenta — todas las que tengan saldo, no una selección.'),
    notes: z.string().optional(),
  },
  async (args) => {
    const res = await mcFetch<Record<string, unknown>>('/api/finanzas', {
      body: { action: 'add_snapshot', snapshot: args },
    })
    return ok(res.body)
  },
  { annotations: { title: 'Registrar cierre' } },
)

export const addRecurringTool = tool(
  'add_recurring',
  'Da de alta un cobro fijo (suscripción, renta, servicio) que se repite cada mes o cada año. '
  + 'Aparece en Cobros Fijos y alimenta "ya comprometido" y el burn base. Confirma nombre, '
  + 'monto, día de cobro y cuenta con el dueño antes de llamarla.',
  {
    name: z.string(),
    category: z.string().optional().describe('Por defecto "suscripciones".'),
    periodicity: z.enum(['mensual', 'anual']).optional().describe('Por defecto "mensual".'),
    charge_day: z.number().describe('Día del mes en que se cobra (1-31).'),
    charge_month: z.number().optional().describe('SOLO si periodicity="anual": el mes (1-12).'),
    currency: z.string(),
    amount: z.number(),
    account: z.string().optional().describe('Nombre de la cuenta desde la que se paga (case-insensitive).'),
    notes: z.string().optional(),
  },
  async (args) => {
    const res = await mcFetch<Record<string, unknown>>('/api/finanzas', {
      body: { action: 'add_recurring', recurring: args },
    })
    return ok(res.body)
  },
  { annotations: { title: 'Dar de alta cobro fijo' } },
)
