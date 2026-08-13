import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ComposioConnectionState, PublicToolkitConnection, SafeComposioConnection } from './types'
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

/**
 * A `pending` row whose state token has expired without Composio's callback
 * ever landing (tab closed, provider-side hang — e.g. a Slack workspace
 * gating the install behind admin approval that never came) has no other
 * path back: the callback route is the only code that ever moves a `pending`
 * row, so it would otherwise show "Authorizing…" forever. Swept here, on the
 * read every catalog fetch already does, rather than a cron — cheap
 * (`state='pending'` is always a handful of rows) and no race with a
 * legitimate in-flight callback: that route independently rejects an
 * expired token via the same `state_token_expires_at` column.
 */
async function expireStalePendingConnections(supabase: SupabaseClient): Promise<void> {
  const { error } = await supabase
    .from('composio_connections')
    .update({ state: 'expired', last_error_code: 'timed_out', state_token: null, state_token_expires_at: null })
    .eq('state', 'pending')
    .lt('state_token_expires_at', new Date().toISOString())
  if (error) throw error
}

/** One row per connected/attempted toolkit, keyed by slug — used to join catalog entries with their live state (PRP 01's `GET /api/composio/toolkits`). */
export async function listConnectionsBySlug(supabase: SupabaseClient): Promise<Map<string, PublicToolkitConnection>> {
  await expireStalePendingConnections(supabase)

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

// ── Action selection + MCP minting (PRP 04) ─────────────────────────────────

interface SafeConnectionRow {
  id: string
  display_name: string
  state: ComposioConnectionState
  is_active: boolean
  allowed_tools: string[] | null
  activated_at: string | null
  last_error_code: string | null
  definition_version: number
  mcp_url_ciphertext: string | null
}

/** The action modal's read model — never the URL, never the headers, never any ciphertext. `agentIds` is a second query (mirrors src/lib/custom-actions/repository.ts's own agent-join pattern) since grants live on agent_fleet_config, not this row. */
export async function getSafeConnection(supabase: SupabaseClient, slug: string): Promise<SafeComposioConnection | null> {
  const { data, error } = await supabase
    .from('composio_connections')
    .select('id, display_name, state, is_active, allowed_tools, activated_at, last_error_code, definition_version, mcp_url_ciphertext')
    .eq('id', slug)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const row = data as SafeConnectionRow

  const { data: agentRows, error: agentError } = await supabase
    .from('agent_fleet_config')
    .select('id, composio_connection_ids')
  if (agentError) throw agentError
  const agentIds = (agentRows ?? [])
    .filter((agent: { composio_connection_ids: string[] | null }) => (agent.composio_connection_ids ?? []).includes(slug))
    .map((agent: { id: string }) => agent.id)

  return {
    slug: row.id,
    displayName: row.display_name,
    state: row.state,
    isActive: row.is_active,
    allowedTools: row.allowed_tools ?? [],
    agentIds,
    activatedAt: row.activated_at,
    endpointConfigured: Boolean(row.mcp_url_ciphertext),
    lastErrorCode: row.last_error_code,
    definitionVersion: row.definition_version,
  }
}

export interface ConnectionForActivation {
  state: ComposioConnectionState
  sessionId: string | null
  authConfigId: string | null
  connectedAccountId: string | null
  definitionVersion: number
}

/** The actions route's own read, ahead of minting/updating a session — distinct from getSafeConnection because it needs the auth-config/connected-account/session ids that never reach a browser. */
export async function getConnectionForActivation(supabase: SupabaseClient, slug: string): Promise<ConnectionForActivation | null> {
  const { data, error } = await supabase
    .from('composio_connections')
    .select('state, session_id, auth_config_id, connected_account_id, definition_version')
    .eq('id', slug)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return {
    state: data.state as ComposioConnectionState,
    sessionId: data.session_id as string | null,
    authConfigId: data.auth_config_id as string | null,
    connectedAccountId: data.connected_account_id as string | null,
    definitionVersion: data.definition_version as number,
  }
}

export interface EncryptedEnvelope {
  ciphertext: string
  iv: string
  tag: string
  keyVersion: number
}

export interface ActivateConnectionParams {
  slug: string
  definitionVersion: number
  allowedTools: string[]
  isMutatingMap: Record<string, boolean>
  sessionId: string
  mcpUrlEnvelope: EncryptedEnvelope
  mcpHeadersEnvelope: EncryptedEnvelope
  agentIds: string[]
  memberExposureAcknowledged: boolean
}

/** Wraps the security-definer `activate_composio_connection` RPC (PRP 04's own migration) — the grant write and the activation flip happen in one transaction, same reasoning as custom actions' activation function. Known failure codes pass through as `Error.message`; anything else collapses to `activation_failed` rather than leaking a raw Postgres error. */
export async function activateConnection(supabase: SupabaseClient, params: ActivateConnectionParams): Promise<{ slug: string; active: boolean; agentIds: string[]; definitionVersion: number }> {
  const { data, error } = await supabase.rpc('activate_composio_connection', {
    p_slug: params.slug,
    p_definition_version: params.definitionVersion,
    p_allowed_tools: params.allowedTools,
    p_is_mutating_map: params.isMutatingMap,
    p_session_id: params.sessionId,
    p_mcp_url_ciphertext: params.mcpUrlEnvelope.ciphertext,
    p_mcp_url_iv: params.mcpUrlEnvelope.iv,
    p_mcp_url_tag: params.mcpUrlEnvelope.tag,
    p_mcp_headers_ciphertext: params.mcpHeadersEnvelope.ciphertext,
    p_mcp_headers_iv: params.mcpHeadersEnvelope.iv,
    p_mcp_headers_tag: params.mcpHeadersEnvelope.tag,
    p_secret_key_version: params.mcpUrlEnvelope.keyVersion,
    p_agent_ids: params.agentIds,
    p_member_exposure_acknowledged: params.memberExposureAcknowledged,
  })
  if (error) {
    const known = /connection_not_found|connection_not_ready|definition_conflict|no_effective_grant|member_exposure_ack_required/.exec(error.message)?.[0]
    throw new Error(known ?? 'activation_failed')
  }
  return data as { slug: string; active: boolean; agentIds: string[]; definitionVersion: number }
}
