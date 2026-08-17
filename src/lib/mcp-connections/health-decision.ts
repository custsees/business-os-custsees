// No `server-only` marker: pure decision logic, directly unit-testable —
// same reasoning as drift-decision.ts's own header. health.ts (the I/O
// wrapper that actually probes providers and reads/writes Supabase) imports
// from here and keeps the marker.

export const CONSECUTIVE_FAILURES_BEFORE_DEACTIVATION = 3

export type HealthClassification = 'auth' | 'transient'

export interface ProbeOutcome {
  ok: boolean
  classification?: HealthClassification
  errorCode?: string
}

export interface HealthUpdateDecision {
  ok: boolean
  consecutiveHealthFailures: number
  deactivate: boolean
}

/**
 * Only an `auth`-classified failure ever counts toward deactivation
 * (dapta-mcp-integration PRP 05: "timeout, 429, and 5xx record a transient
 * failure and do not deactivate"), and only a `connected` connection can BE
 * deactivated — a connection that's already `pending`/`failed`/`expired`/
 * `revoked` has no "active" state a health check could meaningfully take
 * away.
 */
export function decideHealthUpdate(
  current: { state: string; consecutiveHealthFailures: number },
  outcome: ProbeOutcome,
): HealthUpdateDecision {
  const consecutiveHealthFailures = outcome.ok ? 0 : current.consecutiveHealthFailures + 1
  const deactivate = !outcome.ok
    && outcome.classification === 'auth'
    && consecutiveHealthFailures >= CONSECUTIVE_FAILURES_BEFORE_DEACTIVATION
    && current.state === 'connected'
  return { ok: outcome.ok, consecutiveHealthFailures, deactivate }
}
