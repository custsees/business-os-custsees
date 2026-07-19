import type { UserRole } from '@/types/database'

/**
 * Server-only policy: which daemon agent ids (daemon/agents.json — a string
 * id like "operator"/"assistant", not a Supabase row) each role may invoke,
 * and which one is their default. The app is the trust boundary (multi-agent
 * epic PRP 04): the daemon runs whatever agentId it's handed, so this file —
 * not the client — decides what a request is ALLOWED to ask for.
 *
 * Edit this to match your own agents.json fleet. `'all'` means "no
 * restriction, forward whatever the client asked for" (still validated
 * against the daemon's real registry via GET /agents where it matters, e.g.
 * the picker). A deployment with no agents.json has only the registry's
 * synthesized "default" agent — every role resolves to it regardless of
 * what's configured here.
 */
const ROLE_AGENT_ACCESS: Record<UserRole, { allowed: string[] | 'all'; default: string | null }> = {
  owner: { allowed: 'all', default: null },
  admin: { allowed: 'all', default: null },
  member: { allowed: ['assistant'], default: 'assistant' },
}

export function allowedAgentIds(role: UserRole): string[] | 'all' {
  return ROLE_AGENT_ACCESS[role].allowed
}

function defaultAgentIdFor(role: UserRole): string | null {
  return ROLE_AGENT_ACCESS[role].default
}

/**
 * Never trust a client-supplied agentId as-is — resolve it against this
 * role's policy. An unlisted/forged id silently falls back to the role's
 * default (or the first allowed id) instead of erroring, so a stale/forged
 * request still degrades to a safe, scoped agent rather than failing the turn.
 */
export function resolveAuthorizedAgentId(role: UserRole, requested: string | undefined): string | undefined {
  const allowed = allowedAgentIds(role)
  if (allowed === 'all') return requested
  if (requested && allowed.includes(requested)) return requested
  return defaultAgentIdFor(role) ?? allowed[0]
}
