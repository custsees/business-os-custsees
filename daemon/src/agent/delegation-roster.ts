import type { AgentProfile } from './registry.js'

const MAX_ROSTER_LINES = 20

/**
 * agent-mcp-equipment PRP 04, decision 3 — the default agent is never
 * auto-granted another agent's MCP connections, but it should be able to
 * tell the human who to ask instead. Returns `''` for a non-default agent
 * (only the default agent gets this fragment) or when there's nothing
 * worth reporting.
 *
 * The daemon has no concept of "the current requester's role" anywhere in
 * its turn-handling path today — role gating happens entirely app-side,
 * before a turn ever reaches here (grepped: zero references). Threading a
 * new per-turn role field through the whole chat API contract just for
 * this hint would be a much bigger change than the roster itself deserves.
 * Instead: a teammate is listed only if its own `visibleToRoles` is a
 * superset of the default agent's own `visibleToRoles`. That's a static,
 * per-refresh property (no per-request data needed) giving the same
 * safety guarantee decision 3 asks for — whoever can legitimately reach
 * the default agent right now can, by construction, also see every
 * teammate this filter allows through.
 *
 * The two `?? []`/`?? [owner, admin, member]` fallbacks below are
 * deliberately asymmetric, not a copy-paste mismatch: an unknown *self*
 * visibility must widen the assumed audience (so the filter stays strict),
 * an unknown *other* visibility must narrow it (so an agent of uncertain
 * sensitivity is never mentioned). `agent_fleet_config.visible_to_roles`
 * is DB `not null`, so `undefined` here means a stale cached payload from
 * before this field existed app-side, or the env-only synthesized single
 * agent — not a row that genuinely has no restriction.
 */
type RosterCandidate = Pick<AgentProfile, 'id' | 'name' | 'isActive' | 'visibleToRoles' | 'effectiveMcpConnectionIds'>

export function buildDelegationRoster(
  agent: Pick<AgentProfile, 'id' | 'isDefault' | 'visibleToRoles'>,
  allAgents: readonly RosterCandidate[],
): string {
  if (!agent.isDefault) return ''

  const defaultVisibility = new Set(agent.visibleToRoles ?? ['owner', 'admin', 'member'])
  const lines: string[] = []
  for (const other of allAgents) {
    if (other.id === agent.id || !other.isActive) continue
    if (other.effectiveMcpConnectionIds.length === 0) continue
    const otherVisibility = new Set(other.visibleToRoles ?? [])
    const safeToMention = [...defaultVisibility].every((role) => otherVisibility.has(role))
    if (!safeToMention) continue
    lines.push(`- ${other.name} (${other.id}): ${other.effectiveMcpConnectionIds.join(', ')}`)
  }
  if (lines.length === 0) return ''

  const truncated = lines.length > MAX_ROSTER_LINES
  const shown = truncated ? lines.slice(0, MAX_ROSTER_LINES) : lines
  const footer = truncated ? [`... y ${lines.length - MAX_ROSTER_LINES} más`] : []

  return [
    'Otros agentes de este equipo y las conexiones MCP que tienen — tú NO las heredas; si el humano necesita algo de una de ellas, delega o dile a quién preguntar:',
    ...shown,
    ...footer,
  ].join('\n')
}
