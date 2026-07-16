import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'
import { mcFetch } from '../../mc/client.js'

const STATUS = ['backlog', 'todo', 'in_progress', 'done', 'archived'] as const

function ok(body: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return { content: [{ type: 'text', text: JSON.stringify(body) }] }
}

async function action(payload: Record<string, unknown>) {
  const res = await mcFetch<Record<string, unknown>>('/api/openclaw/action', { body: payload })
  return ok(res.body)
}

export const createTaskTool = tool(
  'create_task',
  'Crea una tarea en el tablero (Kanban). Úsala cuando el usuario pida recordar, dar seguimiento o hacer algo después.',
  {
    title: z.string().describe('Título corto de la tarea'),
    description: z.string().optional().describe('Detalle opcional'),
    status: z.enum(STATUS).optional().describe('Columna inicial (por defecto backlog)'),
    tags: z.array(z.string()).optional(),
    assignTo: z.string().optional().describe('Nombre o email del asignado'),
  },
  async (args) => action({ action: 'create_task', ...args }),
  { annotations: { title: 'Crear tarea' } },
)

export const updateTaskTool = tool(
  'update_task',
  'Actualiza una tarea existente por su id (título, descripción, estado o etiquetas).',
  {
    taskId: z.string().describe('UUID de la tarea'),
    title: z.string().optional(),
    description: z.string().optional(),
    status: z.enum(STATUS).optional(),
    tags: z.array(z.string()).optional(),
  },
  async (args) => action({ action: 'update_task', ...args }),
  { annotations: { title: 'Actualizar tarea' } },
)

export const queryTasksTool = tool(
  'query_tasks',
  'Lista tareas del tablero, opcionalmente filtradas por estado. Úsala para responder "¿qué tengo pendiente?".',
  {
    status: z.enum(STATUS).optional(),
    limit: z.number().int().min(1).max(50).optional(),
  },
  async (args) => action({ action: 'query_tasks', ...args }),
  { annotations: { title: 'Consultar tareas', readOnlyHint: true } },
)
