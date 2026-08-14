import type { DeckMcpConnectionInfo, DeckSkillInfo } from '@/features/deck/types'
import type { ToolPolicy } from './types'
import type { ConnectionToolUsage } from './tool-usage'
import { daptaConfiguredPackIds } from './providers/dapta/packs'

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
      usedBySkills: Array.from(new Set(
        conn.allowedTools.flatMap((toolName) => skillsByQualifiedTool.get(`mcp__${conn.serverName}__${toolName}`) ?? []),
      )),
    })
  }
  return out
}
