import type { AgentProfile } from './registry.js'
import type { RemoteMcpConnection } from './mcp-connections.js'
import { effectiveToolsForAgent } from './effective-tools.js'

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

// Fallback when a connection carries no timeoutMs (old cached payload from
// before PRP 04 shipped app-side — see mcp-connections.ts's schema comment).
const DEFAULT_REMOTE_MCP_TOOL_TIMEOUT_MS = 30_000

// Hard ceiling regardless of what a provider declares (PRP 04: "cap all
// provider values below the turn timeout") — well under AGENT_TIMEOUT_MS
// (600_000ms default) so a slow third party can never hold a turn open
// anywhere near it. This file stays config.js-free by design (see header),
// so this is a fixed constant rather than a fraction of the real turn
// timeout; config.js's own AGENT_TIMEOUT_MS is checked against it in
// remote-mcp.test.ts instead.
const MAX_REMOTE_MCP_TOOL_TIMEOUT_MS = 120_000

function boundedTimeoutMs(connection: Pick<RemoteMcpConnection, 'timeoutMs'>): number {
  return Math.min(connection.timeoutMs ?? DEFAULT_REMOTE_MCP_TOOL_TIMEOUT_MS, MAX_REMOTE_MCP_TOOL_TIMEOUT_MS)
}

export interface RemoteMcpToolPolicy {
  name: string
  /**
   * Always `always_ask` (PRP 04) — never varies per generic policy. Every
   * mounted tool must pass through the host `canUseTool` callback so reads/
   * previews can be auto-allowed there (no visible prompt) while commit/
   * direct_effect tools park on a real QuestionCard; this is also what makes
   * PRP 05's per-call rate limit and lifecycle logging enforceable without
   * an MCP proxy. Corrects the shipped Composio implementation's
   * `always_allow`, which skipped the host round-trip for reads entirely.
   */
  permission_policy: 'always_ask'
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
 *
 * A second, independent filter (PRP 04) drops any tool whose policy reads
 * `restricted` even if it somehow made it into `allowedTools` — the app's
 * own `activate_mcp_connection` already refuses to persist one there, but
 * "not mounted" is a security property this function should hold on its
 * own, not one it should trust a single upstream check to have enforced.
 *
 * agent-mcp-equipment PRP 04: also intersects with
 * `agent.directMcpToolGrants[slug]` via `effectiveToolsForAgent` — the
 * same independent-recompute posture as the restricted filter above, so a
 * per-agent narrowing is enforced here even if `effectiveAllowedTools`
 * (registry.ts) somehow disagreed.
 */
export function remoteServersForAgent(
  agent: Pick<AgentProfile, 'effectiveMcpConnectionIds' | 'directMcpToolGrants'>,
  connections: ReadonlyMap<string, RemoteMcpConnection>,
): Record<string, RemoteMcpServerConfig> {
  const servers: Record<string, RemoteMcpServerConfig> = {}
  for (const slug of agent.effectiveMcpConnectionIds) {
    const connection = connections.get(slug)
    if (!connection) continue
    const mountable = effectiveToolsForAgent(connection.allowedTools, connection.toolPolicyMap, agent.directMcpToolGrants[slug])
    servers[connection.serverName] = {
      type: 'http',
      url: connection.mcpUrl,
      headers: connection.mcpHeaders,
      tools: mountable.map((name) => ({ name, permission_policy: 'always_ask' as const })),
      timeout: boundedTimeoutMs(connection),
    }
  }
  return servers
}

/** Never 'restricted' — a restricted tool never reaches `allowedTools` at all: `activate_mcp_connection` refuses to persist one there. */
export type RemoteToolPolicy = 'safe_read' | 'sensitive_read' | 'preview' | 'commit' | 'direct_effect'

export interface RemoteToolMeta {
  connectionId: string
  provider: string
  serverName: string
  displayName: string
  /** Bare tool id (server prefix stripped) — for confirmation copy and run-log rows. */
  toolName: string
  policy: RemoteToolPolicy
}

export const APPROVAL_POLICIES = new Set<RemoteToolPolicy>(['commit', 'direct_effect'])

export function requiresApproval(policy: RemoteToolPolicy): boolean {
  return APPROVAL_POLICIES.has(policy)
}

/**
 * Qualified name (`mcp__<server>__<TOOL>`) → connection/tool metadata, for
 * EVERY remote tool this agent is granted — not only the commit/direct_effect
 * subset PRP 04's `RemoteApprovalTool`/`remoteApprovalToolIndex` indexed
 * (renamed and broadened here, PRP 05): the rate limiter and run log apply
 * to every non-health remote call, not only the ones that ask a human.
 * engine.ts's canUseTool uses `policy` to decide both whether a call needs
 * confirmation and what to write to the run log — never recomputes the
 * classification itself (the app already did, this just carries it
 * through). Only granted tools are indexed; a lookup miss means "not a
 * remote tool this agent has," which canUseTool treats as auto-allow (a
 * business-os or other local tool).
 */
export function remoteToolIndex(
  agent: Pick<AgentProfile, 'effectiveMcpConnectionIds' | 'directMcpToolGrants'>,
  connections: ReadonlyMap<string, RemoteMcpConnection>,
): Map<string, RemoteToolMeta> {
  const index = new Map<string, RemoteToolMeta>()
  for (const slug of agent.effectiveMcpConnectionIds) {
    const connection = connections.get(slug)
    if (!connection) continue
    // agent-mcp-equipment PRP 04: indexed set matches exactly what
    // remoteServersForAgent mounts — same effectiveToolsForAgent call, so
    // the rate limiter/run log can never see a tool the agent wasn't
    // actually narrowed to (or miss one it was).
    const granted = effectiveToolsForAgent(connection.allowedTools, connection.toolPolicyMap, agent.directMcpToolGrants[slug])
    for (const tool of granted) {
      const policy = connection.toolPolicyMap[tool]
      if (!policy || policy === 'restricted') continue
      index.set(`mcp__${connection.serverName}__${tool}`, {
        connectionId: connection.slug,
        provider: connection.provider,
        serverName: connection.serverName,
        displayName: connection.displayName,
        toolName: tool,
        policy,
      })
    }
  }
  return index
}
