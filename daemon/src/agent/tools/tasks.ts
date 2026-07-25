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
    project: z.string().optional().describe('Nombre del proyecto donde va la tarea (proyecto activo; si no existe, la herramienta devuelve la lista disponible)'),
  },
  async (args) => action({ action: 'create_task', ...args }),
  { annotations: { title: 'Crear tarea' } },
)

export const updateTaskTool = tool(
  'update_task',
  'Actualiza una tarea existente por su id (título, descripción, estado, etiquetas o proyecto).',
  {
    taskId: z.string().describe('UUID de la tarea'),
    title: z.string().optional(),
    description: z.string().optional(),
    status: z.enum(STATUS).optional(),
    tags: z.array(z.string()).optional(),
    project: z.string().nullable().optional().describe('Nombre del proyecto a asignar, o null para quitarla de su proyecto'),
  },
  async (args) => action({ action: 'update_task', ...args }),
  { annotations: { title: 'Actualizar tarea' } },
)

export const queryTasksTool = tool(
  'query_tasks',
  'Lista tareas del tablero, opcionalmente filtradas por estado o proyecto. Úsala para responder "¿qué tengo pendiente?".',
  {
    status: z.enum(STATUS).optional(),
    project: z.string().optional().describe('Filtra por nombre de proyecto (activo)'),
    limit: z.number().int().min(1).max(50).optional(),
  },
  async (args) => action({ action: 'query_tasks', ...args }),
  { annotations: { title: 'Consultar tareas', readOnlyHint: true } },
)

export const createProjectTool = tool(
  'create_project',
  'Crea un proyecto (agrupador de tareas con color) en el tablero. Úsalo antes de meter varias tareas relacionadas bajo un mismo proyecto.',
  {
    name: z.string().describe('Nombre del proyecto (p.ej. "Mudanza")'),
    color: z.string().optional().describe('Color hex de la paleta; si se omite se asigna uno automáticamente'),
  },
  async (args) => action({ action: 'create_project', ...args }),
  { annotations: { title: 'Crear proyecto' } },
)

export const queryProjectsTool = tool(
  'query_projects',
  'Lista los proyectos del tablero con su conteo de tareas abiertas. Úsalo para saber qué proyectos existen antes de asignar tareas.',
  {
    includeClosed: z.boolean().optional().describe('Incluir también los proyectos cerrados'),
  },
  async (args) => action({ action: 'query_projects', ...args }),
  { annotations: { title: 'Consultar proyectos', readOnlyHint: true } },
)

export const updateProjectTool = tool(
  'update_project',
  'Renombra, recolorea, cierra o reabre un proyecto (por nombre o id). Cerrar un proyecto deja sus tareas abiertas sin proyecto.',
  {
    project: z.string().describe('Nombre o id del proyecto objetivo'),
    name: z.string().optional(),
    color: z.string().optional(),
    status: z.enum(['active', 'closed']).optional().describe('"closed" lo cierra, "active" lo reabre'),
  },
  async (args) => action({ action: 'update_project', ...args }),
  { annotations: { title: 'Actualizar proyecto' } },
)
