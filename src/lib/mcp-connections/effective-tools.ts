import type { ToolPolicy } from './types'

/**
 * agent-mcp-equipment PRP 01, decision 2 — the workspace's `allowed_tools`
 * is always the ceiling; a per-agent `mcp_tool_grants` entry only narrows
 * it, never widens it. No `server-only` import here, transitively either —
 * this must stay unit-testable and importable from both the app and the
 * daemon (dapta-mcp-integration PRPs 05/06 hit the same trap five times).
 *
 * `agentGrant === undefined` means "no per-agent entry for this
 * connection" — the agent gets every workspace-enabled tool, exactly
 * today's behavior. `agentGrant === []` is a deliberate, distinct state:
 * the agent is explicitly granted nothing from this connection. Callers
 * must not conflate the two.
 */
export function effectiveToolsForAgent(
  connectionAllowedTools: readonly string[],
  toolPolicyMap: Readonly<Record<string, ToolPolicy>>,
  agentGrant: readonly string[] | undefined,
): string[] {
  const notRestricted = connectionAllowedTools.filter((tool) => toolPolicyMap[tool] !== 'restricted')
  if (agentGrant === undefined) return notRestricted

  const granted = new Set(agentGrant)
  return notRestricted.filter((tool) => granted.has(tool))
}

/**
 * PRP 02's `inertTools` — tools the agent is granted but the workspace no
 * longer enables (or has since marked restricted). PRP 01's decision: keep
 * these entries rather than pruning them on a workspace edit, so re-enabling
 * the tool silently re-arms the agent. Rendering this list is what keeps
 * that "silently" honest — see the picker requirement in PRP 03.
 */
export function inertToolsForAgent(
  connectionAllowedTools: readonly string[],
  toolPolicyMap: Readonly<Record<string, ToolPolicy>>,
  agentGrant: readonly string[] | undefined,
): string[] {
  if (agentGrant === undefined) return []
  const notRestricted = new Set(connectionAllowedTools.filter((tool) => toolPolicyMap[tool] !== 'restricted'))
  return agentGrant.filter((tool) => !notRestricted.has(tool))
}
