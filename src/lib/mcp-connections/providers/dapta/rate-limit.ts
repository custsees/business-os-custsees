/**
 * No `server-only` marker — exercised directly by rate-limit.test.ts, same
 * reasoning as client.ts's header comment: only ever imported from API
 * routes in practice.
 *
 * Owner-scoped attempt throttle for the Dapta connection-validation routes
 * (PRP 02 security requirement: "prevent the endpoint becoming a key oracle
 * or Dapta hammer"). In-memory, keyed by the authenticated user id — these
 * routes are already owner/admin-gated, so this is a lightweight abuse
 * safeguard against a compromised/scripted admin session, not the
 * multi-tenant per-connection usage quota dapta-mcp-integration PRP 05
 * builds for ongoing tool calls. Matches this codebase's existing pattern of
 * a small in-process Map for a single-instance deployment (catalog.ts,
 * composio-connections.ts) rather than a new table for a narrow control.
 */

const MAX_ATTEMPTS = 5
const WINDOW_MS = 10 * 60_000

interface Window {
  count: number
  windowStart: number
}

const attempts = new Map<string, Window>()

export function checkDaptaAttemptLimit(userId: string): { allowed: boolean; retryAfterMs: number } {
  const now = Date.now()
  const existing = attempts.get(userId)
  if (!existing || now - existing.windowStart >= WINDOW_MS) {
    attempts.set(userId, { count: 1, windowStart: now })
    return { allowed: true, retryAfterMs: 0 }
  }
  if (existing.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterMs: existing.windowStart + WINDOW_MS - now }
  }
  existing.count += 1
  return { allowed: true, retryAfterMs: 0 }
}
