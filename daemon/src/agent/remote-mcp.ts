import type { AgentProfile } from './registry.js'
import type { RemoteMcpConnection } from './mcp-connections.js'

/**
 * Per-turn assembly of remote MCP server configs (dapta-mcp-integration
 * PRP 01 — was mcp-app-connections PRP 05, Composio-only) — deliberately
 * pure and config.js-free, mirroring connection-grants.ts, so it's directly
 * testable without the full daemon env. engine.ts calls this once per turn;
 * these are plain serializable objects (not the stateful McpServer instance
 * PRP 29's business-os factory guards against sharing across concurrent
 * turns), but per-turn construction still matters for a different reason:
 * grants and the active connections catalog change underneath a long-lived
 * process, and a module-level constant would freeze whatever was true at the
 * last registry refresh.
 */

// A bounded per-tool-call ceiling so a slow third party cannot hold a turn
// open anywhere near AGENT_TIMEOUT_MS (600_000ms default). Flat across every
// provider deliberately — per-provider tuning would be speculative with zero
// live Dapta latency data; revisit once a real workspace exists to measure.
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
 * route already decrypted — this function never touches any provider SDK or
 * crypto. `tools` is defence in depth (epic ground truth): the app already
 * filtered `allowedTools` at mint/save time, this makes the SDK enforce the
 * same list even if the provider's own server advertises more. No
 * `alwaysLoad` — deferred discovery is the correct default for a catalog
 * that can reach hundreds of tools.
 */
export function remoteServersForAgent(
  agent: Pick<AgentProfile, 'effectiveMcpConnectionIds'>,
  connections: ReadonlyMap<string, RemoteMcpConnection>,
): Record<string, RemoteMcpServerConfig> {
  const servers: Record<string, RemoteMcpServerConfig> = {}
  for (const slug of agent.effectiveMcpConnectionIds) {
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

const MUTATING_POLICIES = new Set(['commit', 'direct_effect', 'restricted'])

/**
 * Qualified name (`mcp__<server>__<TOOL>`) → app/tool metadata, for every
 * remote tool this agent is granted whose policy requires confirmation
 * (commit/direct_effect — restricted included defensively, though
 * activate_mcp_connection already refuses to grant a restricted tool).
 * engine.ts's canUseTool reads this to decide which tool calls need
 * confirmation — never recomputes the classification itself (the app
 * already did, this just carries it through). Only granted+gated tools are
 * indexed; a granted-but-safe tool is absent, so a plain map lookup miss
 * means "auto-allow," matching how the existing AskUserQuestion branch is
 * the only other manual gate in canUseTool.
 */
export function remoteMutatingToolIndex(
  agent: Pick<AgentProfile, 'effectiveMcpConnectionIds'>,
  connections: ReadonlyMap<string, RemoteMcpConnection>,
): Map<string, RemoteMutatingTool> {
  const index = new Map<string, RemoteMutatingTool>()
  for (const slug of agent.effectiveMcpConnectionIds) {
    const connection = connections.get(slug)
    if (!connection) continue
    for (const tool of connection.allowedTools) {
      const policy = connection.toolPolicyMap[tool]
      if (!policy || !MUTATING_POLICIES.has(policy)) continue
      index.set(`mcp__${connection.serverName}__${tool}`, {
        serverName: connection.serverName,
        displayName: connection.displayName,
        toolLabel: tool,
      })
    }
  }
  return index
}
