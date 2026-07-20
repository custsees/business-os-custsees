import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'
import { mcFetch } from '../../mc/client.js'

function ok(body: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return { content: [{ type: 'text', text: JSON.stringify(body) }] }
}

export const queryLocalEventSourcesTool = tool(
  'query_local_event_sources',
  'Obtiene las URLs habilitadas para rastrear eventos locales, junto con la ubicación, intereses y edades de la familia configurados en Settings.',
  {},
  async () => {
    const res = await mcFetch<Record<string, unknown>>('/api/local-events/agent', {
      body: { action: 'query_config' },
    })
    return ok(res.body)
  },
  { annotations: { title: 'Consultar fuentes de eventos locales', readOnlyHint: true } },
)

export const storeLocalEventsTool = tool(
  'store_local_events',
  'Registra eventos locales encontrados hoy. El dedup lo hace esta herramienta (por fuente+título+fecha) — envía TODOS los que encontraste relevantes, aunque creas que ya los mandaste antes. La respuesta trae solo los que son NUEVOS; usa esa lista (no la que enviaste) para armar el mensaje.',
  {
    events: z.array(
      z.object({
        sourceUrl: z.string().describe('URL de la página donde se encontró el evento'),
        title: z.string(),
        eventDate: z.string().optional().describe('Fecha ISO del evento si se conoce'),
        description: z.string().optional(),
        location: z.string().optional(),
        url: z.string().optional().describe('Enlace al detalle del evento, si lo hay'),
      }),
    ),
  },
  async (args) => {
    const res = await mcFetch<Record<string, unknown>>('/api/local-events/agent', {
      body: { action: 'store_events', events: args.events },
    })
    return ok(res.body)
  },
  { annotations: { title: 'Registrar eventos locales nuevos' } },
)
