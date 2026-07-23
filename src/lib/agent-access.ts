import type { UserRole } from '@/types/database'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * Server-only policy: which daemon agent ids each role may invoke, and which
 * one is their default. The app is the trust boundary (multi-agent epic
 * PRP 04): the daemon runs whatever agentId it's handed, so this file — not
 * the client — decides what a request is ALLOWED to ask for.
 *
 * PRP 13: the policy DATA moved from a hand-edited, code-level Record to each
 * agent_fleet_config row's own `visible_to_roles` column — a new agent
 * created from Settings is owner/admin-only by default (safe default) instead
 * of invisible-until-someone-edits-this-file-and-redeploys. owner/admin
 * always see everything regardless of visible_to_roles: they administer the
 * fleet, excluding them from their own administration would be nonsensical.
 * The enforcement MECHANISM is unchanged — still resolved server-side, still
 * never trusting a client-supplied agentId beyond what this resolves to.
 */
export interface FleetAgentAccessInfo {
  id: string
  isDefault: boolean
  visibleToRoles: string[]
}

/** Agentes activos + su visible_to_roles/is_default — lo mínimo que esta política necesita. */
export async function loadFleetAccessInfo(): Promise<FleetAgentAccessInfo[]> {
  const supabase = createServiceClient()
  const { data } = await supabase
    .from('agent_fleet_config')
    .select('id, is_default, visible_to_roles')
    .eq('is_active', true)
  return (data ?? []).map((row) => ({
    id: row.id as string,
    isDefault: row.is_default as boolean,
    visibleToRoles: (row.visible_to_roles as string[] | null) ?? [],
  }))
}

/**
 * `'all'` = sin restricción (owner/admin — todavía se valida contra la
 * flota real vía GET /agents donde importa, p.ej. el picker). Un deployment
 * sin filas activas en agent_fleet_config solo tiene el agente "default"
 * sintetizado por el registro — todo rol resuelve a ese, sin importar esta política.
 */
export function allowedAgentIds(role: UserRole, fleet: FleetAgentAccessInfo[]): string[] | 'all' {
  if (role === 'owner' || role === 'admin') return 'all'
  return fleet.filter((a) => a.visibleToRoles.includes(role)).map((a) => a.id)
}

function defaultAgentIdFor(role: UserRole, fleet: FleetAgentAccessInfo[]): string | null {
  if (role === 'owner' || role === 'admin') return null
  const visible = fleet.filter((a) => a.visibleToRoles.includes(role))
  return visible.find((a) => a.isDefault)?.id ?? visible[0]?.id ?? null
}

/**
 * Never trust a client-supplied agentId as-is — resolve it against this
 * role's policy. An unlisted/forged id silently falls back to the role's
 * default (or the first allowed id) instead of erroring, so a stale/forged
 * request still degrades to a safe, scoped agent rather than failing the turn.
 */
export function resolveAuthorizedAgentId(
  role: UserRole,
  requested: string | undefined,
  fleet: FleetAgentAccessInfo[],
): string | undefined {
  const allowed = allowedAgentIds(role, fleet)
  if (allowed === 'all') return requested
  if (requested && allowed.includes(requested)) return requested
  return defaultAgentIdFor(role, fleet) ?? allowed[0]
}
