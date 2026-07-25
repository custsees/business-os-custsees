import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'
import { mcFetch } from '../../mc/client.js'

function ok(body: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return { content: [{ type: 'text', text: JSON.stringify(body) }] }
}

/**
 * Command Deck (PRP-06) — respalda el modo "Ask" del Recall: el agente busca
 * en el historial completo (tabla conversations) y responde citando la(s)
 * sesión(es) correcta(s). Misma ruta que el modo Keyword del navegador
 * (/api/deck/recall), autenticada por el bearer compartido en vez de cookie
 * de sesión — ver requireDeckAccess en la app.
 */
export const searchHistoryTool = tool(
  'search_history',
  'Busca en el historial completo de conversaciones de esta instalación (todas las fuentes: chat web, Telegram, cron) por palabras clave. Devuelve fragmentos resaltados con fecha, agente y origen — úsalo para responder preguntas sobre el pasado ("¿cuándo decidimos...?", "qué dijo el agente sobre...") citando la sesión encontrada.',
  {
    query: z.string().min(1).describe('Palabras clave a buscar (español o inglés)'),
    limit: z.number().int().min(1).max(20).optional().describe('Máximo de resultados (default 15)'),
  },
  async (args) => {
    const res = await mcFetch<Record<string, unknown>>('/api/deck/recall', {
      body: { query: args.query, limit: args.limit },
    })
    return ok(res.body)
  },
  { annotations: { title: 'Buscar en el historial', readOnlyHint: true } },
)
