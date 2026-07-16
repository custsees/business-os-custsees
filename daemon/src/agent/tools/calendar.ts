import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'
import { mcFetch } from '../../mc/client.js'

function ok(body: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return { content: [{ type: 'text', text: JSON.stringify(body) }] }
}

// IMPORTANTE: los eventos SIEMPRE van por /api/calendar/agent (la app dueña del
// puente `gog` + el espejo). El daemon NUNCA ejecuta `gog` ni el pen de python.
async function calendar(payload: Record<string, unknown>) {
  const res = await mcFetch<Record<string, unknown>>('/api/calendar/agent', { body: payload })
  return ok(res.body)
}

export const queryEventsTool = tool(
  'query_events',
  'Consulta eventos del calendario en un rango de fechas (lee del espejo local).',
  {
    from: z.string().describe('ISO date/datetime inicio'),
    to: z.string().describe('ISO date/datetime fin'),
    calendarIds: z.array(z.string()).optional(),
  },
  async (args) => calendar({ action: 'query_events', ...args }),
  { annotations: { title: 'Consultar calendario', readOnlyHint: true } },
)

export const createEventTool = tool(
  'create_event',
  'Crea un evento en Google Calendar (y el espejo local en un solo paso).',
  {
    accountEmail: z.string().describe('Cuenta Google dueña del calendario'),
    googleCalendarId: z.string().describe('Id del calendario (ej. primary)'),
    title: z.string(),
    start: z.string().describe('ISO datetime de inicio'),
    end: z.string().describe('ISO datetime de fin'),
    allDay: z.boolean().optional(),
    description: z.string().optional(),
    location: z.string().optional(),
    attendees: z.array(z.string()).optional(),
    taskId: z.string().optional().describe('Vincula el evento a una tarea del tablero'),
  },
  async (args) => calendar({ action: 'create_event', ...args }),
  { annotations: { title: 'Crear evento' } },
)
