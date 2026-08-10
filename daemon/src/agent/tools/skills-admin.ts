import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'
import { mcFetch } from '../../mc/client.js'

function ok(body: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return { content: [{ type: 'text', text: JSON.stringify(body) }] }
}

export const createSkillTool = tool(
  'create_skill',
  'Crea un skill nuevo: un paquete de guía + herramientas que un agente puede equipar. Úsalo cuando el usuario pida una capacidad nueva y reutilizable, no una tarea puntual. Never create a connection or accept a provider webhook URL here; direct the owner to Capabilities > Integrations > Connected Actions.',
  {
    id: z.string().min(1).regex(/^[a-z0-9-]+$/, 'usa minúsculas, números y guiones'),
    name: z.string().min(1),
    description: z.string().optional(),
    category: z.string().optional(),
    tools: z.array(z.string()).default([]),
    prompt: z.string().min(1).describe('Guía en lenguaje natural — qué hace este skill y cuándo usarlo'),
  },
  async (args) => {
    const res = await mcFetch<Record<string, unknown>>('/api/openclaw/action', {
      body: { action: 'create_skill', ...args },
    })

    if (res.body?.ok) {
      // Dynamic import to prevent circular dependency at top-level module load time
      const { registry } = await import('../registry.js')
      await registry.reload().catch(() => {})
    }

    return ok(res.body)
  },
  { annotations: { title: 'Crear skill' } },
)
