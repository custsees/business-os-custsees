import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { DeckMcpConnectionInfo } from '@/features/deck/types'
import type { ToolPolicy } from './types'
import type { ConnectionToolUsage } from './tool-usage'
import { getConnectionToolUsage, getConnectionUsage } from './runs'
import {
  projectMcpConnectionsForDeck,
  type AgentGrantForProjection,
  type McpConnectionForProjection,
  type ProjectMcpConnectionsOptions,
} from './deck-projection-decision'

export type { ProjectMcpConnectionsOptions } from './deck-projection-decision'
export { projectMcpConnectionsForDeck } from './deck-projection-decision'

/**
 * Safe, active-only MCP connection projection for Deck inventory and the
 * Autonomy surfaces that read it (LinkPicker, CoverageView drift, the
 * Blueprint Equipment section) — dapta-mcp-integration PRP 06. Provider-
 * neutral by construction (queries `mcp_connections` directly, not a
 * Dapta-only table), though `packIds` is only ever non-empty for a provider
 * with a capability-pack concept (Dapta today).
 *
 * Only `is_active` connections are included — a connected-but-unconfigured
 * row (state='connected', is_active=false) has nothing to reflect here; that
 * finer "Connected — configure" distinction is a provider card concern
 * (DaptaCard/useDaptaConnection, owner/admin only), not this inventory.
 *
 * This function is the I/O shell only; the actual per-connection shaping
 * (role filtering, warning-state, qualified-name construction) is pure and
 * lives in deck-projection-decision.ts, independently tested.
 */

interface McpConnectionRow {
  id: string
  provider: string
  display_name: string
  server_name: string
  is_active: boolean
  allowed_tools: string[] | null
  tool_policy_map: Record<string, ToolPolicy> | null
  consecutive_health_failures: number
  last_health_ok: boolean | null
  configuration_review_required: boolean
}

interface AgentGrantRow {
  id: string
  mcp_connection_ids: string[] | null
  visible_to_roles: string[] | null
  mcp_tool_grants: Record<string, string[]> | null
}

export async function listSafeMcpConnectionsForDeck(
  supabase: SupabaseClient,
  opts: ProjectMcpConnectionsOptions = {},
): Promise<DeckMcpConnectionInfo[]> {
  const { data: connectionRows, error: connectionError } = await supabase
    .from('mcp_connections')
    .select('id, provider, display_name, server_name, is_active, allowed_tools, tool_policy_map, consecutive_health_failures, last_health_ok, configuration_review_required')
    .eq('is_active', true)
  if (connectionError) throw connectionError
  const rows = (connectionRows ?? []) as McpConnectionRow[]
  if (rows.length === 0) return []

  const { data: agentRows, error: agentError } = await supabase
    .from('agent_fleet_config')
    .select('id, mcp_connection_ids, visible_to_roles, mcp_tool_grants')
  if (agentError) throw agentError
  const agents: AgentGrantForProjection[] = ((agentRows ?? []) as AgentGrantRow[]).map((row) => ({
    id: row.id,
    mcpConnectionIds: row.mcp_connection_ids ?? [],
    visibleToRoles: row.visible_to_roles ?? [],
    mcpToolGrants: row.mcp_tool_grants ?? {},
  }))

  const toolUsageByConnection = new Map<string, ReadonlyMap<string, ConnectionToolUsage>>()
  const connections: McpConnectionForProjection[] = []
  for (const row of rows) {
    const [toolUsage, connectionUsage] = await Promise.all([
      getConnectionToolUsage(supabase, row.id),
      getConnectionUsage(supabase, row.id),
    ])
    toolUsageByConnection.set(row.id, toolUsage)
    connections.push({
      id: row.id,
      provider: row.provider,
      displayName: row.display_name,
      serverName: row.server_name,
      allowedTools: row.allowed_tools ?? [],
      toolPolicyMap: row.tool_policy_map ?? {},
      consecutiveHealthFailures: row.consecutive_health_failures,
      lastHealthOk: row.last_health_ok,
      configurationReviewRequired: row.configuration_review_required,
      usage: { count: connectionUsage.count, limit: connectionUsage.limit },
    })
  }

  return projectMcpConnectionsForDeck(connections, agents, toolUsageByConnection, opts)
}
