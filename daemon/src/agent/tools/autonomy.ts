import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'
import { mcFetch } from '../../mc/client.js'

function ok(body: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return { content: [{ type: 'text', text: JSON.stringify(body) }] }
}

async function action(payload: Record<string, unknown>) {
  try {
    const res = await mcFetch<Record<string, unknown>>('/api/openclaw/action', { body: payload })
    return ok(res.body)
  } catch (error: any) {
    if (error.status === 404) {
      return ok({ error: 'Modulo deshabilitado en esta instalacion' })
    }
    throw error
  }
}

export const queryJobsTool = tool(
  'query_jobs',
  'Busca trabajos (jobs) en el catalogo de autonomia (Autonomy Map). Retorna el estado en vivo de cada uno.',
  {
    department: z.string().optional().describe('Filtrar por departamento'),
    autonomy: z.enum(['manual', 'assisted', 'autonomous']).optional().describe('Filtrar por nivel de autonomia actual'),
    status: z.enum(['not_started', 'in_development', 'live']).optional().describe('Filtrar por estado del proyecto de automatizacion'),
    presentation: z.enum(['staged', 'always_on']).optional().describe('Omitir esto retorna ambos. "staged" = procesos discretos que se migran; "always_on" = flujos continuos.'),
  },
  async (args) => action({ action: 'query_jobs', ...args }),
  { annotations: { title: 'Query autonomy jobs' } },
)

export const updateJobStatusTool = tool(
  'update_job_status',
  'Actualiza el estado de desarrollo de un job en el Autonomy Board.',
  {
    jobId: z.string().describe('ID exacto del job (ej. hr-01-onboarding)'),
    status: z.enum(['not_started', 'in_development', 'live']).optional(),
    notes: z.string().nullable().optional().describe('Notas de progreso'),
    selfReported: z.boolean().optional().describe('Obligatorio true si marcas status="live" sin vincular un artefacto'),
  },
  async (args) => action({ action: 'update_job_status', ...args }),
  { annotations: { title: 'Update job status' } },
)

export const linkJobTool = tool(
  'link_job',
  'Vincula o desvincula un job de un artefacto de la flota (agente, skill, cron, tool o ruta de API) que lo implementa.',
  {
    jobId: z.string().describe('ID del job'),
    link: z.object({
      // 'tool'/'api' agregados en agent-blueprint-taxonomy PRP 04 -- sin
      // inventario de flota que los respalde (a diferencia de skill/agent/
      // cron), se aceptan tal cual se los pase el agente.
      kind: z.enum(['skill', 'agent', 'cron', 'tool', 'api']),
      ref: z.string().describe('Nombre del skill/tool, ID del agente/cron, o la ruta de API'),
      label: z.string().describe('Etiqueta amigable a mostrar (ej. "Agente HR" o "Skill Reclutamiento")'),
    }).optional(),
    unlink: z.boolean().optional().describe('Si true, elimina el vínculo actual'),
  },
  async (args) => action({ action: 'link_job', ...args }),
  { annotations: { title: 'Link job to artifact' } },
)

export const queryBlueprintsTool = tool(
  'query_blueprints',
  'Busca blueprints (posiciones/roles) en el catalogo de autonomia. Retorna que jobs posee cada uno y que agentes de la flota lo declaran (agent_fleet_config.blueprint_ids).',
  {
    department: z.string().optional().describe('Filtrar por departamento'),
  },
  async (args) => action({ action: 'query_blueprints', ...args }),
  { annotations: { title: 'Query agent blueprints' } },
)
