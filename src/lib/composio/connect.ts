import 'server-only'
import { getComposioClient } from './client'

/**
 * Composio's `connectedAccounts.link()` — the current, non-deprecated path
 * for Composio-managed OAuth (epic README ground truth: `initiate()` is
 * being retired for this exact combination). `allowMultiple` is
 * deliberately left at its default (`false`): decision 3 makes a connection
 * installation-wide, one per toolkit, matching this table's slug-as-primary-key
 * design — a second overlapping Composio account for the same toolkit would
 * just orphan itself against a schema that only tracks one row per slug.
 *
 * Per Composio's own callback contract, the browser returns to `callbackUrl`
 * carrying `?status=success` or `?status=failed` — never a connected-account
 * id. Retrieving the real id is a separate lookup (`findActiveConnectedAccount`).
 */
export async function beginLink(userId: string, authConfigId: string, callbackUrl: string): Promise<{ redirectUrl: string }> {
  const composio = getComposioClient()
  const request = await composio.connectedAccounts.link(userId, authConfigId, { callbackUrl })
  // redirectUrl is nullable on ConnectionRequest for non-redirectable auth
  // schemes (API key, etc.) — every curated toolkit here uses OAuth via a
  // Composio-managed auth config, so a missing URL means something upstream
  // is misconfigured, not a legitimate state to silently continue past.
  if (!request.redirectUrl) throw new Error('composio_link_missing_redirect')
  return { redirectUrl: request.redirectUrl }
}

export interface FoundConnectedAccount {
  id: string
  status: 'INITIALIZING' | 'INITIATED' | 'ACTIVE' | 'FAILED' | 'EXPIRED' | 'INACTIVE' | 'REVOKED'
}

/** Most recent connected account for this user+toolkit, or null if none exists yet (the callback can land before Composio has finished settling the account — callers should treat "not found" as still-pending, not as an error). */
export async function findLatestConnectedAccount(userId: string, toolkitSlug: string): Promise<FoundConnectedAccount | null> {
  const composio = getComposioClient()
  const result = await composio.connectedAccounts.list({
    userIds: [userId],
    toolkitSlugs: [toolkitSlug],
    orderBy: 'created_at',
    limit: 1,
  })
  const item = result.items[0]
  if (!item) return null
  return { id: item.id, status: item.status as FoundConnectedAccount['status'] }
}

/** Permanent revoke — Composio's delete() removes the account and its tokens, unlike disable() which only pauses it. Matches this epic's own "Revoke immediately clears... and disables" language (decision language in the epic README). */
export async function revokeConnectedAccount(connectedAccountId: string): Promise<void> {
  const composio = getComposioClient()
  await composio.connectedAccounts.delete(connectedAccountId)
}
