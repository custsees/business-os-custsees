import { createSdkMcpServer } from '@anthropic-ai/claude-agent-sdk'
import { createTaskTool, updateTaskTool, queryTasksTool, createProjectTool, queryProjectsTool, updateProjectTool } from './tasks.js'
import { queryEventsTool, createEventTool } from './calendar.js'
import { addMovementTool, queryFinancesTool, addSnapshotTool, addRecurringTool } from './finanzas.js'
import {
  listFinanceDocumentsTool,
  readFinanceDocumentTool,
  fetchFinanceDocumentTool,
  updateFinanceDocumentTool,
  importMovementsTool,
  releaseStaleFinanceDocumentsTool,
  queryFinanceSignalsTool,
  createFinanceAccountTool,
} from './finance-docs.js'
import { notifyOwnerTool } from './notify.js'
import { delegateToAgentTool } from './delegate.js'
import { queryLocalEventSourcesTool, storeLocalEventsTool } from './local-events.js'
import { searchHistoryTool } from './recall.js'
import { storeMemoryTool } from './memory.js'
import { queryJobsTool, updateJobStatusTool, linkJobTool, queryBlueprintsTool } from './autonomy.js'
import { createSkillTool } from './skills-admin.js'
import { createCronTool } from './cron-admin.js'
import { checkMcpConnectionsHealthTool } from './mcp-health.js'
import { createCustomActionTools, type ActionActor } from '../custom-actions.js'
import type { PublicCustomAction } from '../custom-actions-config.js'

/**
 * Servidor MCP in-process 'business-os'. Cada herramienta business-os es una
 * llamada HTTP fina a las rutas de la app (contrato en docs/AGENT-SERVER.md);
 * delegate_to_agent es la excepción — corre un sub-turno vía engine.ts (ver
 * ese archivo para el porqué del import dinámico). La app es dueña de la
 * validación y los efectos; el daemon no toca Postgres directo.
 *
 * Factory, NO singleton (PRP 29): `createSdkMcpServer` devuelve un único
 * `McpServer` con estado (`instance`), pensado para UNA sesión a la vez. Dos
 * turnos concurrentes (p.ej. dos crons con el mismo minuto de disparo — ver
 * scheduler.ts) que reciban el MISMO objeto pueden pisarse el registro de
 * tools entre sí. engine.ts llama a esta función una vez POR TURNO en vez de
 * importar un objeto compartido; las tools individuales de abajo sí son
 * closures sin estado (un fetch por invocación) y es seguro reusarlas en
 * cada llamada.
 */
export function createBusinessOsServer(context?: { agentId: string; source: 'agent' | 'cron'; actor: ActionActor; actionDefinitions: PublicCustomAction[] }) {
  return createSdkMcpServer({
    name: 'business-os',
    version: '0.1.0',
    tools: [
      createTaskTool,
      updateTaskTool,
      queryTasksTool,
      createProjectTool,
      queryProjectsTool,
      updateProjectTool,
      queryEventsTool,
      createEventTool,
      addMovementTool,
      queryFinancesTool,
      addSnapshotTool,
      addRecurringTool,
      listFinanceDocumentsTool,
      readFinanceDocumentTool,
      fetchFinanceDocumentTool,
      updateFinanceDocumentTool,
      importMovementsTool,
      releaseStaleFinanceDocumentsTool,
      queryFinanceSignalsTool,
      createFinanceAccountTool,
      notifyOwnerTool,
      delegateToAgentTool,
      queryLocalEventSourcesTool,
      storeLocalEventsTool,
      searchHistoryTool,
      storeMemoryTool,
      queryJobsTool,
      updateJobStatusTool,
      linkJobTool,
      queryBlueprintsTool,
      createSkillTool,
      createCronTool,
      checkMcpConnectionsHealthTool,
      ...(context ? createCustomActionTools({ agentId: context.agentId, source: context.source, actor: context.actor, actions: context.actionDefinitions }) : []),
    ],
  })
}

/** Ids sin cualificar de las tools business-os (para scoping por agente — ver ../registry.ts). */
export const BUSINESS_OS_TOOL_IDS = [
  'create_task', 'update_task', 'query_tasks',
  'create_project', 'query_projects', 'update_project',
  'query_events', 'create_event',
  'add_movement', 'query_finances', 'add_snapshot', 'add_recurring',
  'list_finance_documents', 'read_finance_document', 'fetch_finance_document',
  'update_finance_document', 'import_movements', 'release_stale_finance_documents',
  'query_finance_signals', 'create_finance_account',
  'notify_owner',
  'query_local_event_sources', 'store_local_events',
  'search_history',
  'store_memory',
  'query_jobs', 'update_job_status', 'link_job', 'query_blueprints',
  'create_skill', 'create_cron',
  'check_mcp_connections_health',
]

export interface ToolCategory {
  id: string
  label: string
  tools: string[]
}

export const TOOL_CATEGORIES: ToolCategory[] = [
  { id: 'tasks', label: 'tasks', tools: ['create_task', 'update_task', 'query_tasks', 'create_project', 'query_projects', 'update_project'] },
  { id: 'calendar', label: 'calendar', tools: ['query_events', 'create_event'] },
  { id: 'finance', label: 'finance', tools: ['add_movement', 'query_finances', 'add_snapshot', 'add_recurring', 'list_finance_documents', 'read_finance_document', 'fetch_finance_document', 'update_finance_document', 'import_movements', 'release_stale_finance_documents', 'query_finance_signals', 'create_finance_account'] },
  { id: 'notify', label: 'notify', tools: ['notify_owner'] },
  { id: 'local-events', label: 'localEvents', tools: ['query_local_event_sources', 'store_local_events'] },
  { id: 'memory', label: 'memory', tools: ['search_history', 'store_memory'] },
  { id: 'autonomy', label: 'autonomy', tools: ['query_jobs', 'update_job_status', 'link_job', 'query_blueprints'] },
  { id: 'fleet-admin', label: 'fleetAdmin', tools: ['create_skill', 'create_cron'] },
  { id: 'mcp-ops', label: 'mcpOps', tools: ['check_mcp_connections_health'] },
]

// Nombres MCP totalmente cualificados para la allowlist (mcp__<server>__<tool>).
export const BUSINESS_OS_TOOL_NAMES = BUSINESS_OS_TOOL_IDS.map((t) => `mcp__business-os__${t}`)

/** delegate_to_agent es SIEMPRE opt-in vía canDelegateTo (nunca parte del set "todo permitido" por defecto — ver ../registry.ts). */
export const DELEGATE_TOOL_ID = 'delegate_to_agent'
export const DELEGATE_TOOL_NAME = `mcp__business-os__${DELEGATE_TOOL_ID}`

// Tools SDK integradas (no MCP) que un agente sin `tools` declarado obtiene
// hoy — el "set completo" para backward-compat (ver engine.ts).
export const BUILTIN_TOOL_IDS = ['WebSearch', 'WebFetch', 'Read', 'TodoWrite']

/** El techo daemon-wide: nada que un agente declare en `tools`/`skills` puede ir MÁS ALLÁ de esto. */
export const DAEMON_ALLOWLIST_IDS = [...BUSINESS_OS_TOOL_IDS, ...BUILTIN_TOOL_IDS]

/** Bare id → nombre MCP cualificado si es una tool business-os; si no (built-in del SDK), tal cual. */
export function qualifyToolId(bare: string): string {
  return BUSINESS_OS_TOOL_IDS.includes(bare) ? `mcp__business-os__${bare}` : bare
}
