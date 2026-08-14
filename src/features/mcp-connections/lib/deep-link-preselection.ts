/**
 * Pure preselection logic for the Capabilities deep-link contract
 * (dapta-mcp-integration PRP 06) — `?pack=<id>` and `?agent=<id>` become
 * unsaved suggestions inside DaptaConfigModal's load-time selection, never
 * an automatic mutation. No framework imports, so this stays testable under
 * this repo's Node-only vitest setup (see vitest.config.mts's own header)
 * even though the component consuming it needs a browser to exercise for
 * real.
 */

export interface PackForPreselection {
  id: string
  tools: readonly string[]
}

/** Unions every tool from each requested (and actually known) pack id into the base selection. An id that doesn't match any real pack is silently ignored — the deep-link contract's own "unknown params degrade safely" rule. */
export function mergeInitialDaptaToolSelection(
  baseTools: readonly string[],
  packs: readonly PackForPreselection[],
  initialPackIds: readonly string[],
): string[] {
  const suggested = initialPackIds.flatMap((packId) => packs.find((p) => p.id === packId)?.tools ?? [])
  if (suggested.length === 0) return [...baseTools]
  return Array.from(new Set([...baseTools, ...suggested]))
}

export interface AgentForPreselection {
  id: string
  isActive: boolean
}

/** Unions a deep-linked agent id into the base grant selection — only when it resolves to a real, active agent from the same fleet fetch; a garbage or inactive id is silently dropped rather than smuggled into the save payload. */
export function mergeInitialDaptaAgentSelection(
  baseAgentIds: readonly string[],
  agents: readonly AgentForPreselection[],
  initialAgentId: string | null | undefined,
): string[] {
  if (!initialAgentId) return [...baseAgentIds]
  const isReal = agents.some((a) => a.id === initialAgentId && a.isActive)
  if (!isReal || baseAgentIds.includes(initialAgentId)) return [...baseAgentIds]
  return [...baseAgentIds, initialAgentId]
}
