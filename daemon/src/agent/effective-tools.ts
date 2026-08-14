import type { RemoteMcpConnection } from './mcp-connections.js'

/**
 * agent-mcp-equipment PRP 04, decision 2 — the workspace's `allowedTools`
 * is always the ceiling; a per-agent grant only narrows it, never widens
 * it. Daemon-side mirror of `src/lib/mcp-connections/effective-tools.ts`'s
 * `effectiveToolsForAgent`, deliberately duplicated rather than shared
 * across the app/daemon boundary — this codebase's own precedent
 * (`connection-grants.ts`'s comment: "mirrors action-grants.ts") is
 * independent-and-tested, not a cross-package import. `registry.test.ts`
 * carries a fixture both copies are checked against so they can't
 * silently diverge.
 *
 * `agentGrant === undefined` ⇒ no per-agent entry for this connection ⇒
 * every non-restricted workspace tool (today's behavior, unchanged).
 * `agentGrant === []` is a distinct, deliberate state: granted nothing.
 */
export function effectiveToolsForAgent(
  connectionAllowedTools: readonly string[],
  toolPolicyMap: Readonly<RemoteMcpConnection['toolPolicyMap']>,
  agentGrant: readonly string[] | undefined,
): string[] {
  const notRestricted = connectionAllowedTools.filter((tool) => toolPolicyMap[tool] !== 'restricted')
  if (agentGrant === undefined) return notRestricted

  const granted = new Set(agentGrant)
  return notRestricted.filter((tool) => granted.has(tool))
}
