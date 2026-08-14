import type { DeckMcpConnectionInfo, DeckSkillInfo } from '@/features/deck/types'
import type { ToolPolicy } from './types'
import type { ConnectionToolUsage } from './tool-usage'
import { daptaConfiguredPackIds } from './providers/dapta/packs'
import { effectiveToolsForAgent } from './effective-tools'

/**
 * Pure projection logic for listSafeMcpConnectionsForDeck (dapta-mcp-
 * integration PRP 06) — no `server-only` import, no Supabase client, same
 * "extract the zero-I/O decision logic into a sibling file" seam PRP 05
 * established for drift/health/rate-limit-policy. deck-projection.ts does
 * the fetching and calls this with already-loaded rows.
 */

export interface McpConnectionForProjection {
  id: string
  provider: string
  displayName: string
  serverName: string
  allowedTools: string[]
  toolPolicyMap: Record<string, ToolPolicy>
  consecutiveHealthFailures: number
  lastHealthOk: boolean | null
  configurationReviewRequired: boolean
  usage: { count: number; limit: number }
}

export interface AgentGrantForProjection {
  id: string
  mcpConnectionIds: string[]
  visibleToRoles: string[]
  /** agent-mcp-equipment PRP 05: connection slug -> granted tool names, same shape/semantics as agent_fleet_config.mcp_tool_grants (absent slug ⇒ every workspace-enabled tool). */
  mcpToolGrants: Record<string, string[]>
}

export interface ProjectMcpConnectionsOptions {
  skills?: readonly DeckSkillInfo[]
  visibleToRole?: 'owner' | 'admin' | 'member'
}

export function projectMcpConnectionsForDeck(
  connections: readonly McpConnectionForProjection[],
  agents: readonly AgentGrantForProjection[],
  toolUsageByConnection: ReadonlyMap<string, ReadonlyMap<string, ConnectionToolUsage>>,
  opts: ProjectMcpConnectionsOptions = {},
): DeckMcpConnectionInfo[] {
  const skillsByQualifiedTool = new Map<string, string[]>()
  for (const skill of opts.skills ?? []) {
    for (const tool of skill.tools) {
      const list = skillsByQualifiedTool.get(tool)
      if (list) list.push(skill.name)
      else skillsByQualifiedTool.set(tool, [skill.name])
    }
  }

  const out: DeckMcpConnectionInfo[] = []
  for (const conn of connections) {
    const grantedTo = agents.filter((a) => a.mcpConnectionIds.includes(conn.id))
    const memberVisibleAgentIds = grantedTo.filter((a) => a.visibleToRoles.includes('member')).map((a) => a.id)
    const directAgentIds = opts.visibleToRole === 'member' ? memberVisibleAgentIds : grantedTo.map((a) => a.id)

    // "Reachable through an agent visible to their role" — a member sees
    // nothing at all for a connection no member-visible agent is granted,
    // rather than a connection card with an empty directAgentIds list.
    if (opts.visibleToRole === 'member' && directAgentIds.length === 0) continue

    const toolUsage = toolUsageByConnection.get(conn.id) ?? new Map<string, ConnectionToolUsage>()
    const packIds = conn.provider === 'dapta' ? daptaConfiguredPackIds(conn.allowedTools) : []

    // Keyed by directAgentIds only — the same role-filtered set, so a
    // member view never leaks an owner-only agent's grant size either.
    const effectiveToolCountByAgentId: Record<string, number> = {}
    for (const agentId of directAgentIds) {
      const grant = grantedTo.find((a) => a.id === agentId)
      effectiveToolCountByAgentId[agentId] = effectiveToolsForAgent(conn.allowedTools, conn.toolPolicyMap, grant?.mcpToolGrants[conn.id]).length
    }

    const healthDegraded = conn.consecutiveHealthFailures > 0 && conn.lastHealthOk === false
    const rateLimited = conn.usage.count >= conn.usage.limit
    const state: 'active' | 'warning' = healthDegraded || conn.configurationReviewRequired || rateLimited ? 'warning' : 'active'

    out.push({
      id: conn.id,
      provider: conn.provider,
      displayName: conn.displayName,
      state,
      packIds,
      allowedTools: conn.allowedTools.map((toolName) => {
        const qualifiedName = `mcp__${conn.serverName}__${toolName}`
        const usage = toolUsage.get(toolName)
        return {
          qualifiedName,
          bareName: toolName,
          policy: conn.toolPolicyMap[toolName] ?? 'safe_read',
          invocations: usage?.count ?? 0,
          lastUsedAt: usage?.lastUsedAt ?? null,
        }
      }),
      directAgentIds,
      effectiveToolCountByAgentId,
      usedBySkills: Array.from(new Set(
        conn.allowedTools.flatMap((toolName) => skillsByQualifiedTool.get(`mcp__${conn.serverName}__${toolName}`) ?? []),
      )),
    })
  }
  return out
}
