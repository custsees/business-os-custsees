import { createSdkMcpServer } from '@anthropic-ai/claude-agent-sdk'
import { createTaskTool, updateTaskTool, queryTasksTool } from './tasks.js'
import { queryEventsTool, createEventTool } from './calendar.js'
import { addMovementTool, queryFinancesTool } from './finanzas.js'
import { notifyOwnerTool } from './notify.js'

/**
 * Servidor MCP in-process 'business-os'. Cada herramienta es una llamada HTTP
 * fina a las rutas de la app (contrato en docs/AGENT-SERVER.md). La app es
 * dueña de la validación y los efectos; el daemon no toca Postgres directo.
 */
export const businessOsServer = createSdkMcpServer({
  name: 'business-os',
  version: '0.1.0',
  tools: [
    createTaskTool,
    updateTaskTool,
    queryTasksTool,
    queryEventsTool,
    createEventTool,
    addMovementTool,
    queryFinancesTool,
    notifyOwnerTool,
  ],
})

// Nombres MCP totalmente cualificados para la allowlist (mcp__<server>__<tool>).
export const BUSINESS_OS_TOOL_NAMES = [
  'create_task', 'update_task', 'query_tasks',
  'query_events', 'create_event',
  'add_movement', 'query_finances',
  'notify_owner',
].map((t) => `mcp__business-os__${t}`)
