import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'
import { mcFetch } from '../../mc/client.js'

/**
 * memory.ts — escritura en el Cerebro Artificial (epic family-finance, PRP 04).
 *
 * La sala Neuronas era estrictamente de lectura: una carpeta que el humano
 * curaba a mano. Esta tool la vuelve read/write, así que el endpoint marca cada
 * memoria escrita por un agente como tal — nunca se disfraza de nota del dueño.
 *
 * Es GENÉRICA a propósito (cualquier agente o módulo puede guardar memorias);
 * el pipeline de estados de cuenta es sólo su primer usuario.
 */

export const storeMemoryTool = tool(
  'store_memory',
  'Guarda una memoria markdown en el Cerebro Artificial (sala Neuronas). Úsala para lo que debe SOBREVIVIR a la conversación: el resumen de un estado de cuenta procesado, un cierre mensual, un hecho que valdrá dentro de un año. El mismo `name` sobrescribe — reprocesar algo actualiza su nodo en vez de duplicarlo.',
  {
    name: z.string()
      .describe('Slug kebab-case, único y estable. Es la llave con la que otros [[links]] apuntan aquí. Ej: "finanzas-bbva-2026-03".'),
    description: z.string()
      .describe('UNA línea. Es lo que se ve en el grafo y con lo que la búsqueda hace match — que diga el hecho, no el tema.'),
    type: z.enum(['user', 'project', 'feedback', 'reference']).optional()
      .describe('reference (por defecto) para hechos y registros; project para trabajo en curso.'),
    content: z.string()
      .describe('El cuerpo en markdown. Cifras concretas, no adjetivos: dentro de un año esto es todo lo que quedará.'),
    links: z.array(z.string()).optional()
      .describe('Slugs de memorias relacionadas, p. ej. el mes anterior y el resumen anual. Un slug que aún no existe es válido: marca algo por escribir.'),
  },
  async (args) => {
    const res = await mcFetch<Record<string, unknown>>('/api/cerebro/memory', {
      body: { ...args, type: args.type ?? 'reference', written_by: 'agent' },
      timeoutMs: 20_000,
    })
    // Un 503 (MEMORY_ROOT sin configurar) NO es un fallo del turno: la memoria
    // es best-effort y el registro real vive en la base. Se devuelve el motivo
    // para que el agente lo diga en voz alta en vez de fingir que guardó.
    return { content: [{ type: 'text' as const, text: JSON.stringify(res.body) }] }
  },
  { annotations: { title: 'Guardar memoria' } },
)
