import { forwardToDaemon } from '@/lib/daemon-proxy'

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

/** canDelegateTo entries that self-reference or don't name a currently active agent. */
export function invalidDelegateTargets(
  selfId: string,
  canDelegateTo: string[] | null | undefined,
  activeIds: ReadonlySet<string>,
): string[] {
  if (!canDelegateTo) return []
  return canDelegateTo.filter((t) => t === selfId || !activeIds.has(t))
}
