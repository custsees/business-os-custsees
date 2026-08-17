import { randomBytes } from 'node:crypto'

/**
 * Single-use, expiring token validated against the mcp_connections row
 * itself (state_token/state_token_expires_at columns) rather than an
 * httpOnly cookie like the calendar OAuth flow's precedent — see
 * src/lib/mcp-connections/repository.ts's header comment for why. No
 * `server-only` marker: these are pure functions with no Supabase/Composio
 * access, kept directly unit-testable the same way mutating.ts/curated.ts
 * are.
 */

const STATE_TOKEN_TTL_MS = 10 * 60_000 // matches the calendar flow's 600s cookie maxAge

export function generateStateToken(): string {
  return randomBytes(24).toString('base64url')
}

export function stateTokenExpiresAt(): string {
  return new Date(Date.now() + STATE_TOKEN_TTL_MS).toISOString()
}

export function isStateTokenValid(params: {
  storedToken: string | null | undefined
  storedExpiresAt: string | null | undefined
  providedToken: string | null | undefined
}): boolean {
  const { storedToken, storedExpiresAt, providedToken } = params
  if (!storedToken || !storedExpiresAt || !providedToken) return false
  if (storedToken !== providedToken) return false
  const expires = new Date(storedExpiresAt).getTime()
  if (Number.isNaN(expires)) return false
  return expires > Date.now()
}
