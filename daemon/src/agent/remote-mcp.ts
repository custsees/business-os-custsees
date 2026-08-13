import type { AgentProfile } from './registry.js'
import type { RemoteComposioConnection } from './composio-connections.js'

/**
 * Per-turn assembly of remote MCP server configs (mcp-app-connections
 * PRP 05) — deliberately pure and config.js-free, mirroring
 * connection-grants.ts, so it's directly testable without the full daemon
 * env. engine.ts calls this once per turn; these are plain serializable
 * objects (not the stateful McpServer instance PRP 29's business-os factory
 * guards against sharing across concurrent turns), but per-turn
 * construction still matters for a different reason: grants and the active
 * connections catalog change underneath a long-lived process, and a
 * module-level constant would freeze whatever was true at the last registry
 * refresh.
 */

// A bounded per-tool-call ceiling so a slow third party cannot hold a turn
// open anywhere near AGENT_TIMEOUT_MS (600_000ms default).
const REMOTE_MCP_TOOL_TIMEOUT_MS = 30_000

export interface RemoteMcpToolPolicy {
  name: string
  permission_policy: 'always_allow'
}

export interface RemoteMcpServerConfig {
  type: 'http'
  url: string
  headers?: Record<string, string>
  tools: RemoteMcpToolPolicy[]
  timeout: number
}

/**
 * One config per connection this agent is explicitly granted (decision 6 —
 * never inferred from an unrestricted tool scope, and never derived from
 * `tools: null`). url/headers are taken verbatim from what the app's bearer
 * route already decrypted — this function never touches Composio or crypto.
 * `tools` is defence in depth (epic ground truth): the app already filtered
 * `allowedTools` at PRP 04 mint/save time, this makes the SDK enforce the
 * same list even if Composio's own server advertises more. No `alwaysLoad`
 * — deferred discovery is the correct default for a catalog that can reach
 * hundreds of tools.
 */
export function remoteServersForAgent(
  agent: Pick<AgentProfile, 'effectiveComposioConnectionIds'>,
  connections: ReadonlyMap<string, RemoteComposioConnection>,
): Record<string, RemoteMcpServerConfig> {
  const servers: Record<string, RemoteMcpServerConfig> = {}
  for (const slug of agent.effectiveComposioConnectionIds) {
    const connection = connections.get(slug)
    if (!connection) continue
    servers[connection.serverName] = {
      type: 'http',
      url: connection.mcpUrl,
      headers: connection.mcpHeaders,
      tools: connection.allowedTools.map((name) => ({ name, permission_policy: 'always_allow' as const })),
      timeout: REMOTE_MCP_TOOL_TIMEOUT_MS,
    }
  }
  return servers
}

export interface RemoteMutatingTool {
  serverName: string
  displayName: string
  /** Bare tool id (server prefix stripped) — for confirmation copy. */
  toolLabel: string
}

/**
 * Qualified name (`mcp__<server>__<TOOL>`) → app/tool metadata, for every
 * remote tool this agent is granted AND PRP 04 flagged mutating. engine.ts's
 * canUseTool reads this to decide which tool calls need confirmation —
 * never recomputes the classification itself (the app already did, PRP 04
 * persisted it, this just carries it through). Only granted+mutating tools
 * are indexed; a granted-but-non-mutating tool is absent, so a plain map
 * lookup miss means "auto-allow," matching how the existing AskUserQuestion
 * branch is the only other manual gate in canUseTool.
 */
export function remoteMutatingToolIndex(
  agent: Pick<AgentProfile, 'effectiveComposioConnectionIds'>,
  connections: ReadonlyMap<string, RemoteComposioConnection>,
): Map<string, RemoteMutatingTool> {
  const index = new Map<string, RemoteMutatingTool>()
  for (const slug of agent.effectiveComposioConnectionIds) {
    const connection = connections.get(slug)
    if (!connection) continue
    for (const tool of connection.mutatingTools) {
      index.set(`mcp__${connection.serverName}__${tool}`, {
        serverName: connection.serverName,
        displayName: connection.displayName,
        toolLabel: tool,
      })
    }
  }
  return index
}
