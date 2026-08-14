import { effectiveToolsForAgent, inertToolsForAgent } from './effective-tools'
import type { SafeAgentEquipment, SafeAgentEquipmentConnection, ToolPolicy } from './types'

/**
 * agent-mcp-equipment PRP 02 — pure row→read-model projection for
 * `GET /api/settings/agents/[id]/equipment`, kept separate from
 * `repository.ts` (which carries `import 'server-only'`) so this is
 * directly unit-testable, the same split `dapta-mcp-integration` PRPs 05/06
 * used repeatedly for the same reason.
 */
export interface AgentEquipmentConnectionRow {
  id: string
  provider: string
  displayName: string
  allowedTools: string[]
  toolPolicyMap: Record<string, ToolPolicy>
  definitionVersion: number
}

/**
 * `connections` should be every *active* connection, not only ones the
 * agent already holds — the equipment picker needs the full menu. A
 * connection not in `grantedConnectionIds` projects with `isGranted: false`
 * and every tool list empty, regardless of any stale `toolGrants` entry
 * still on record for it.
 */
export function projectAgentEquipment(
  agentId: string,
  grantedConnectionIds: readonly string[],
  toolGrants: Readonly<Record<string, string[]>>,
  connections: readonly AgentEquipmentConnectionRow[],
): SafeAgentEquipment {
  const grantedSet = new Set(grantedConnectionIds)

  return {
    agentId,
    connections: connections.map((row): SafeAgentEquipmentConnection => {
      const isGranted = grantedSet.has(row.id)
      const agentGrant = isGranted ? toolGrants[row.id] : undefined

      return {
        slug: row.id,
        provider: row.provider,
        displayName: row.displayName,
        isGranted,
        workspaceTools: row.allowedTools,
        grantedTools: isGranted ? agentGrant : [],
        effectiveTools: isGranted ? effectiveToolsForAgent(row.allowedTools, row.toolPolicyMap, agentGrant) : [],
        inertTools: isGranted ? inertToolsForAgent(row.allowedTools, row.toolPolicyMap, agentGrant) : [],
        toolPolicyMap: row.toolPolicyMap,
        definitionVersion: row.definitionVersion,
      }
    }),
  }
}
