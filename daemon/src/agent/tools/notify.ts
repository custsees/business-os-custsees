import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'
import { mcFetch } from '../../mc/client.js'
import { log } from '../../log.js'

let lastNotify = 0
const MIN_INTERVAL_MS = 3_000

export const notifyOwnerTool = tool(
  'notify_owner',
  'Envía una notificación push a los dispositivos del dueño. Úsala con moderación, solo para cosas que valga la pena interrumpir.',
  {
    title: z.string(),
    body: z.string(),
    url: z.string().optional().describe('Deep-link a abrir al tocar la notificación'),
    tag: z.string().optional(),
  },
  async (args) => {
    const now = Date.now()
    if (now - lastNotify < MIN_INTERVAL_MS) {
      return { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: 'rate-limited' }) }] }
    }
    lastNotify = now
    const res = await mcFetch<Record<string, unknown>>('/api/notifications/send', { body: args })
    if (!res.ok) log.warn({ status: res.status }, 'notifications/send falló')
    return { content: [{ type: 'text', text: JSON.stringify(res.body) }] }
  },
  { annotations: { title: 'Notificar al dueño' } },
)
