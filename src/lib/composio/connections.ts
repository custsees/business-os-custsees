import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ComposioConnectionState, PublicToolkitConnection } from './types'
import { stateTokenExpiresAt } from './state-token'

/**
 * Reads/writes for `composio_connections` and the `composio_installation`
 * singleton (PRP 01's migration). Callers pass in a service-role Supabase
 * client (`createServiceClient()`) — this module never constructs its own,
 * matching how src/lib/custom-actions keeps Supabase access explicit at the
 * call site rather than hidden inside a shared singleton.
 */

interface ConnectionRow {
  id: string
  display_name: string
  state: ComposioConnectionState
  is_active: boolean
  activated_at: string | null
  last_error_code: string | null
  allowed_tools: string[]
}

export async function getInstallationUserId(supabase: SupabaseClient): Promise<string> {
  const { data, error } = await supabase
    .from('composio_installation')
    .select('composio_user_id')
    .eq('id', true)
    .single()

  if (error || !data) throw new Error('composio_installation_missing')
  return data.composio_user_id as string
}

/** One row per connected/attempted toolkit, keyed by slug — used to join catalog entries with their live state (PRP 01's `GET /api/composio/toolkits`). */
export async function listConnectionsBySlug(supabase: SupabaseClient): Promise<Map<string, PublicToolkitConnection>> {
  const { data, error } = await supabase
    .from('composio_connections')
    .select('id, display_name, state, is_active, activated_at, last_error_code, allowed_tools')

  if (error) throw error

  const map = new Map<string, PublicToolkitConnection>()
  for (const row of (data ?? []) as ConnectionRow[]) {
    map.set(row.id, {
      state: row.state,
      isActive: row.is_active,
      enabledActionCount: row.allowed_tools?.length ?? 0,
      lastErrorCode: row.last_error_code,
    })
  }
  return map
}

// ── Hosted connect flow (PRP 03) ────────────────────────────────────────────
//
// State is validated via the composio_connections row itself (PRP 01's
// state_token/state_token_expires_at columns), not an httpOnly cookie like
// the calendar OAuth flow's precedent. Deliberate deviation, not an
// oversight: the connect POST here is a fetch() call the client follows with
// window.location.href (not a top-level GET redirect that starts the OAuth
// dance the way /api/calendar/oauth/start does), and a Composio connection
// already has a natural DB row (keyed by toolkit slug) to hold a single-use
// token with an expiry from the very first request — a second stateful
// mechanism (cookies) would duplicate what Supabase already models here.

interface ConnectionStateRow {
  id: string
  state: ComposioConnectionState
  is_active: boolean
  connected_account_id: string | null
  auth_config_id: string | null
  state_token: string | null
  state_token_expires_at: string | null
}

/** Begins (or restarts) a connection attempt — upserted in `pending` with a fresh state token. The UI only offers `+ Connect` for state null/failed/revoked (PRP 02's AppCard), so this never disturbs a genuinely `connected` row in normal use. */
export async function upsertPendingConnection(supabase: SupabaseClient, params: {
  slug: string
  displayName: string
  authConfigId: string
  stateToken: string
}): Promise<void> {
  const { error } = await supabase.from('composio_connections').upsert({
    id: params.slug,
    display_name: params.displayName,
    auth_config_id: params.authConfigId,
    state: 'pending',
    last_error_code: null,
    state_token: params.stateToken,
    state_token_expires_at: stateTokenExpiresAt(),
  }, { onConflict: 'id' })
  if (error) throw error
}

export async function findConnectionByStateToken(supabase: SupabaseClient, stateToken: string): Promise<ConnectionStateRow | null> {
  const { data, error } = await supabase
    .from('composio_connections')
    .select('id, state, is_active, connected_account_id, auth_config_id, state_token, state_token_expires_at')
    .eq('state_token', stateToken)
    .maybeSingle()
  if (error) throw error
  return data as ConnectionStateRow | null
}

export async function markConnectionConnected(supabase: SupabaseClient, params: { slug: string; connectedAccountId: string }): Promise<void> {
  const { error } = await supabase
    .from('composio_connections')
    .update({
      state: 'connected',
      connected_account_id: params.connectedAccountId,
      last_error_code: null,
      state_token: null,
      state_token_expires_at: null,
    })
    .eq('id', params.slug)
  if (error) throw error
}

export async function markConnectionFailed(supabase: SupabaseClient, params: { slug: string; errorCode: string }): Promise<void> {
  const { error } = await supabase
    .from('composio_connections')
    .update({
      state: 'failed',
      last_error_code: params.errorCode,
      state_token: null,
      state_token_expires_at: null,
    })
    .eq('id', params.slug)
  if (error) throw error
}

/** Clears the state token without changing `state` — used when a callback arrives with a valid token but Composio hasn't finished settling the account yet (findLatestConnectedAccount returned nothing/not-ACTIVE). The row stays `pending`; the client's bounded poll picks up the eventual ACTIVE status. */
export async function clearConsumedStateToken(supabase: SupabaseClient, slug: string): Promise<void> {
  const { error } = await supabase
    .from('composio_connections')
    .update({ state_token: null, state_token_expires_at: null })
    .eq('id', slug)
  if (error) throw error
}

export async function getConnectionStatus(supabase: SupabaseClient, slug: string): Promise<{ state: ComposioConnectionState; isActive: boolean } | null> {
  const { data, error } = await supabase
    .from('composio_connections')
    .select('state, is_active')
    .eq('id', slug)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return { state: data.state as ComposioConnectionState, isActive: Boolean(data.is_active) }
}

export async function getConnectionForDisconnect(supabase: SupabaseClient, slug: string): Promise<{ connectedAccountId: string | null; state: ComposioConnectionState } | null> {
  const { data, error } = await supabase
    .from('composio_connections')
    .select('connected_account_id, state')
    .eq('id', slug)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return { connectedAccountId: data.connected_account_id as string | null, state: data.state as ComposioConnectionState }
}

/** Order matters: callers must revoke at Composio BEFORE calling this — a row that says `revoked` while Composio still holds a live token is worse than a failed disconnect (epic README ground truth). */
export async function markConnectionRevoked(supabase: SupabaseClient, slug: string): Promise<void> {
  const { error } = await supabase
    .from('composio_connections')
    .update({
      state: 'revoked',
      is_active: false,
      mcp_url_ciphertext: null,
      mcp_url_iv: null,
      mcp_url_tag: null,
      mcp_headers_ciphertext: null,
      mcp_headers_iv: null,
      mcp_headers_tag: null,
    })
    .eq('id', slug)
  if (error) throw error
}
