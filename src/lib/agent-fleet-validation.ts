import { forwardToDaemon } from '@/lib/daemon-proxy'
import { buildCatalog } from '@/features/autonomy/data'
import type { AutonomyMode } from '@/lib/modules'
import { createServiceClient } from '@/lib/supabase/service'

// PRP 13 write-path validation — restores checks that daemon/src/agent/registry.ts's
// old update() used to do before the fleet's mutation path moved from a file
// patch to a direct Supabase write (POST/PATCH /api/settings/agents). Split
// out so both routes share one behavior instead of two copies drifting apart.

/**
 * The daemon's current tool allowlist (capabilities.tools from GET
 * /agents/config), or null if the daemon is unreachable. Returning null (not
 * throwing) lets callers skip the tools check rather than fail the whole
 * mutation — Settings must stay usable even with the daemon down (PRP 13's
 * own design goal), so an unreachable daemon degrades this one check instead
 * of blocking every fleet edit.
 */
export async function fetchToolAllowlist(): Promise<string[] | null> {
  try {
    const res = await forwardToDaemon('/agents/config', { method: 'GET' })
    if (!res.ok) return null
    const data = (await res.json()) as { capabilities?: { tools?: string[] } } | null
    return data?.capabilities?.tools ?? null
  } catch {
    return null
  }
}

/** Tool ids declared that aren't in the daemon's allowlist. Empty (no rejection) if allowlist is null (daemon unreachable) — see fetchToolAllowlist. */
export function unknownTools(tools: string[] | null | undefined, allowlist: string[] | null): string[] {
  if (!tools || !allowlist) return []
  return tools.filter((t) => !allowlist.includes(t))
}

/** Installed Action ids are app data, so this remains strict even while the daemon is offline. */
export async function unknownCustomActions(ids: string[] | null | undefined): Promise<string[]> {
  if (!ids?.length) return []
  const { data, error } = await createServiceClient().from('daemon_custom_actions').select('id').eq('is_active', true).is('connection_revoked_at', null)
  if (error) return [...ids]
  const active = new Set((data ?? []).map((row) => row.id as string))
  return ids.filter((id) => !active.has(id))
}

/** Static daemon tools may be unavailable during an outage; Action ids stay strict because the app owns them. */
export async function unknownFleetToolIds(tools: string[] | null | undefined): Promise<string[]> {
  if (!tools?.length) return []
  const [staticAllowlist, customUnknown] = await Promise.all([fetchToolAllowlist(), unknownCustomActions(tools)])
  const customIds = new Set(tools.filter((id) => !customUnknown.includes(id)))
  if (!staticAllowlist) return tools.filter((id) => !customIds.has(id))
  return tools.filter((id) => !customIds.has(id) && !staticAllowlist.includes(id))
}

/** canDelegateTo entries that self-reference or don't name a currently active agent. */
export function invalidDelegateTargets(
  selfId: string,
  canDelegateTo: string[] | null | undefined,
  activeIds: ReadonlySet<string>,
): string[] {
  if (!canDelegateTo) return []
  return canDelegateTo.filter((t) => t === selfId || !activeIds.has(t))
}

/**
 * blueprint_ids not present in the relevant catalog(s) (agent-blueprint-
 * taxonomy PRP 03). Unlike unknownTools, this check is always strict — the
 * catalog is local JSON with no daemon dependency, so there's no
 * "unreachable, skip the check" case to degrade into.
 *
 * `mode` decides which catalog(s) the ids must resolve against: a
 * mode-scoped agent (business or family) is checked against that one
 * catalog only; an agent with mode NULL ("runs in every mode" — see
 * 20260804010000_agent_fleet_mode.sql) is checked against the UNION of
 * both, since it could be evaluated in either.
 */
export function unknownBlueprints(
  blueprintIds: string[] | null | undefined,
  mode: AutonomyMode | null | undefined,
): string[] {
  if (!blueprintIds || blueprintIds.length === 0) return []
  const validIds = mode
    ? new Set(buildCatalog(mode).getBlueprints().map((b) => b.id))
    : new Set([
        ...buildCatalog('business').getBlueprints().map((b) => b.id),
        ...buildCatalog('family').getBlueprints().map((b) => b.id),
      ])
  return blueprintIds.filter((id) => !validIds.has(id))
}
