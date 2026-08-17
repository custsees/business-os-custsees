import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  ActivateMcpConnectionParams, McpConnectionState, PublicMcpConnectionState, SafeAgentEquipment, SafeMcpConnection, ToolPolicy,
} from './types'
import { getConnectionUsage } from './runs'
import { projectAgentEquipment, type AgentEquipmentConnectionRow } from './agent-equipment-projection'

/**
 * Reads/writes for `mcp_connections` (dapta-mcp-integration PRP 01 — was
 * src/lib/composio/connections.ts against `composio_connections`, moved and
 * generalized in place; every function here is provider-neutral). Callers
 * pass in a service-role Supabase client (`createServiceClient()`) — this
 * module never constructs its own, matching how src/lib/custom-actions keeps
 * Supabase access explicit at the call site rather than hidden inside a
 * shared singleton.
 *
 * Composio's OAuth-specific state (auth_config_id, connected_account_id,
 * state_token, session_id) stays here rather than moving to a provider-only
 * module: it lives on the shared `mcp_connections` row, and every function
 * below that touches it takes/returns those fields by explicit name rather
 * than assuming they exist for every provider. A future non-OAuth provider
 * (Dapta) simply never populates them.
 */

interface ConnectionRow {
  id: string
  display_name: string
  state: McpConnectionState
  is_active: boolean
  activated_at: string | null
  last_error_code: string | null
  allowed_tools: string[]
}

export async function getComposioInstallationUserId(supabase: SupabaseClient): Promise<string> {
  const { data, error } = await supabase
    .from('composio_installation')
    .select('composio_user_id')
    .eq('id', true)
    .single()

  if (error || !data) throw new Error('composio_installation_missing')
  return data.composio_user_id as string
}

/** One row per connected/attempted toolkit, keyed by slug — used to join catalog entries with their live state. */
export async function listConnectionsBySlug(supabase: SupabaseClient): Promise<Map<string, PublicMcpConnectionState>> {
  await expireStalePendingConnections(supabase)

  const { data, error } = await supabase
    .from('mcp_connections')
    .select('id, display_name, state, is_active, activated_at, last_error_code, allowed_tools')

  if (error) throw error

  const map = new Map<string, PublicMcpConnectionState>()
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

/**
 * A `pending` row whose state token has expired without the provider's
 * callback ever landing (tab closed, provider-side hang — e.g. a Slack
 * workspace gating the install behind admin approval that never came) has no
 * other path back: the OAuth callback route is the only code that ever moves
 * a `pending` row, so it would otherwise show "Authorizing…" forever. Swept
 * here, on the read every catalog fetch already does, rather than a cron —
 * cheap (`state='pending'` is always a handful of rows) and no race with a
 * legitimate in-flight callback: that route independently rejects an
 * expired token via the same `state_token_expires_at` column. Only
 * OAuth-strategy providers ever have a row in `pending` state with a
 * populated `state_token`; a direct-key provider like Dapta activates
 * synchronously and never passes through this state.
 */
async function expireStalePendingConnections(supabase: SupabaseClient): Promise<void> {
  const { error } = await supabase
    .from('mcp_connections')
    .update({ state: 'expired', last_error_code: 'timed_out', state_token: null, state_token_expires_at: null })
    .eq('state', 'pending')
    .lt('state_token_expires_at', new Date().toISOString())
  if (error) throw error
}

// ── Hosted OAuth connect flow (Composio-strategy providers) ────────────────

interface ConnectionStateRow {
  id: string
  state: McpConnectionState
  is_active: boolean
  connected_account_id: string | null
  auth_config_id: string | null
  state_token: string | null
  state_token_expires_at: string | null
}

/** Begins (or restarts) a connection attempt — upserted in `pending` with a fresh state token. The UI only offers `+ Connect` for state null/failed/expired/revoked, so this never disturbs a genuinely `connected` row in normal use. */
export async function upsertPendingConnection(supabase: SupabaseClient, params: {
  slug: string
  displayName: string
  provider: string
  providerConnectionKey: string
  serverName: string
  authConfigId: string
  stateToken: string
  stateTokenExpiresAt: string
}): Promise<void> {
  const { error } = await supabase.from('mcp_connections').upsert({
    id: params.slug,
    display_name: params.displayName,
    provider: params.provider,
    provider_connection_key: params.providerConnectionKey,
    server_name: params.serverName,
    auth_config_id: params.authConfigId,
    state: 'pending',
    last_error_code: null,
    state_token: params.stateToken,
    state_token_expires_at: params.stateTokenExpiresAt,
  }, { onConflict: 'id' })
  if (error) throw error
}

export async function findConnectionByStateToken(supabase: SupabaseClient, stateToken: string): Promise<ConnectionStateRow | null> {
  const { data, error } = await supabase
    .from('mcp_connections')
    .select('id, state, is_active, connected_account_id, auth_config_id, state_token, state_token_expires_at')
    .eq('state_token', stateToken)
    .maybeSingle()
  if (error) throw error
  return data as ConnectionStateRow | null
}

export async function markConnectionConnected(supabase: SupabaseClient, params: { slug: string; connectedAccountId: string }): Promise<void> {
  const { error } = await supabase
    .from('mcp_connections')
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
    .from('mcp_connections')
    .update({
      state: 'failed',
      last_error_code: params.errorCode,
      state_token: null,
      state_token_expires_at: null,
    })
    .eq('id', params.slug)
  if (error) throw error
}

export async function clearConsumedStateToken(supabase: SupabaseClient, slug: string): Promise<void> {
  const { error } = await supabase
    .from('mcp_connections')
    .update({ state_token: null, state_token_expires_at: null })
    .eq('id', slug)
  if (error) throw error
}

export async function getConnectionStatus(supabase: SupabaseClient, slug: string): Promise<{ state: McpConnectionState; isActive: boolean } | null> {
  const { data, error } = await supabase
    .from('mcp_connections')
    .select('state, is_active')
    .eq('id', slug)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return { state: data.state as McpConnectionState, isActive: Boolean(data.is_active) }
}

export async function getConnectionForDisconnect(supabase: SupabaseClient, slug: string): Promise<{ connectedAccountId: string | null; state: McpConnectionState } | null> {
  const { data, error } = await supabase
    .from('mcp_connections')
    .select('connected_account_id, state')
    .eq('id', slug)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return { connectedAccountId: data.connected_account_id as string | null, state: data.state as McpConnectionState }
}

/** Order matters: callers must revoke at the provider BEFORE calling this — a row that says `revoked` while the provider still holds a live token/key is worse than a failed disconnect. */
export async function markConnectionRevoked(supabase: SupabaseClient, slug: string): Promise<void> {
  const { error } = await supabase
    .from('mcp_connections')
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

// ── Health (PRP 05) ──────────────────────────────────────────────────────────

export interface ConnectionHealthState {
  state: McpConnectionState
  consecutiveHealthFailures: number
}

/** Null for a connection that no longer exists (e.g. removed between the health cron listing active connections and probing this one) — callers should skip it, not throw. */
export async function getConnectionHealthState(supabase: SupabaseClient, slug: string): Promise<ConnectionHealthState | null> {
  const { data, error } = await supabase
    .from('mcp_connections')
    .select('state, consecutive_health_failures')
    .eq('id', slug)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return { state: data.state as McpConnectionState, consecutiveHealthFailures: data.consecutive_health_failures as number }
}

/** Pure write — health.ts owns the threshold/classification policy that decides `deactivate`. Grants (`agent_fleet_config.mcp_connection_ids`) are never touched here: PRP 05 requires a repaired credential to be reactivated by simply passing the next health check, without an owner having to reconstruct which agents had access. */
export async function updateConnectionHealth(supabase: SupabaseClient, slug: string, params: {
  ok: boolean
  consecutiveHealthFailures: number
  deactivate: boolean
}): Promise<void> {
  const update: Record<string, unknown> = {
    last_health_check_at: new Date().toISOString(),
    last_health_ok: params.ok,
    consecutive_health_failures: params.consecutiveHealthFailures,
  }
  if (params.deactivate) {
    update.state = 'expired'
    update.is_active = false
  }
  const { error } = await supabase.from('mcp_connections').update(update).eq('id', slug)
  if (error) throw error
}

/** A successful configuration save already recomputed `allowed_tools`/`tool_policy_map` from a fresh live discovery (PRP 03's own route) — that IS the "owner/admin reviews and re-saves" PRP 05's drift rules require to clear a pending review flag, so this is the only call site that ever un-sets it. */
export async function clearConfigurationReviewRequired(supabase: SupabaseClient, slug: string): Promise<void> {
  const { error } = await supabase.from('mcp_connections').update({ configuration_review_required: false }).eq('id', slug)
  if (error) throw error
}

// ── Action selection + MCP minting ──────────────────────────────────────────

interface SafeConnectionRow {
  id: string
  provider: string
  display_name: string
  state: McpConnectionState
  is_active: boolean
  allowed_tools: string[] | null
  tool_policy_map: Record<string, ToolPolicy> | null
  activated_at: string | null
  last_error_code: string | null
  definition_version: number
  mcp_url_ciphertext: string | null
  consecutive_health_failures: number
  last_health_check_at: string | null
  last_health_ok: boolean | null
  configuration_review_required: boolean
}

/** The action modal's read model — never the URL, never the headers, never any ciphertext. `agentIds` is a second query (mirrors src/lib/custom-actions/repository.ts's own agent-join pattern) since grants live on agent_fleet_config, not this row. */
export async function getSafeConnection(supabase: SupabaseClient, slug: string): Promise<SafeMcpConnection | null> {
  const { data, error } = await supabase
    .from('mcp_connections')
    .select('id, provider, display_name, state, is_active, allowed_tools, tool_policy_map, activated_at, last_error_code, definition_version, mcp_url_ciphertext, consecutive_health_failures, last_health_check_at, last_health_ok, configuration_review_required')
    .eq('id', slug)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const row = data as SafeConnectionRow

  const { data: agentRows, error: agentError } = await supabase
    .from('agent_fleet_config')
    .select('id, mcp_connection_ids')
  if (agentError) throw agentError
  const agentIds = (agentRows ?? [])
    .filter((agent: { mcp_connection_ids: string[] | null }) => (agent.mcp_connection_ids ?? []).includes(slug))
    .map((agent: { id: string }) => agent.id)

  const usage = await getConnectionUsage(supabase, slug)

  return {
    slug: row.id,
    provider: row.provider,
    displayName: row.display_name,
    state: row.state,
    isActive: row.is_active,
    allowedTools: row.allowed_tools ?? [],
    toolPolicyMap: row.tool_policy_map ?? {},
    agentIds,
    activatedAt: row.activated_at,
    endpointConfigured: Boolean(row.mcp_url_ciphertext),
    lastErrorCode: row.last_error_code,
    definitionVersion: row.definition_version,
    consecutiveHealthFailures: row.consecutive_health_failures ?? 0,
    lastHealthCheckAt: row.last_health_check_at,
    lastHealthOk: row.last_health_ok,
    configurationReviewRequired: row.configuration_review_required ?? false,
    usage,
  }
}

export interface ConnectionForActivation {
  state: McpConnectionState
  sessionId: string | null
  authConfigId: string | null
  connectedAccountId: string | null
  definitionVersion: number
}

/** The actions route's own read, ahead of minting/updating a session — distinct from getSafeConnection because it needs the auth-config/connected-account/session ids that never reach a browser. Composio-shaped fields (authConfigId/connectedAccountId/sessionId) are null for a direct-key provider. */
export async function getConnectionForActivation(supabase: SupabaseClient, slug: string): Promise<ConnectionForActivation | null> {
  const { data, error } = await supabase
    .from('mcp_connections')
    .select('state, session_id, auth_config_id, connected_account_id, definition_version')
    .eq('id', slug)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return {
    state: data.state as McpConnectionState,
    sessionId: data.session_id as string | null,
    authConfigId: data.auth_config_id as string | null,
    connectedAccountId: data.connected_account_id as string | null,
    definitionVersion: data.definition_version as number,
  }
}

/** Wraps the security-definer `activate_mcp_connection` RPC (dapta-mcp-integration PRP 01 — was activate_composio_connection) — the grant write and the activation flip happen in one transaction. Known failure codes pass through as `Error.message`; anything else collapses to `activation_failed` rather than leaking a raw Postgres error. */
export async function activateConnection(supabase: SupabaseClient, params: ActivateMcpConnectionParams): Promise<{ slug: string; active: boolean; agentIds: string[]; definitionVersion: number }> {
  const { data, error } = await supabase.rpc('activate_mcp_connection', {
    p_slug: params.slug,
    p_definition_version: params.definitionVersion,
    p_allowed_tools: params.allowedTools,
    p_tool_policy_map: params.toolPolicyMap,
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
    const known = /connection_not_found|connection_not_ready|definition_conflict|no_effective_grant|member_exposure_ack_required|unpolicied_tool|invalid_policy|restricted_tool_not_allowed/.exec(error.message)?.[0]
    throw new Error(known ?? 'activation_failed')
  }
  return data as { slug: string; active: boolean; agentIds: string[]; definitionVersion: number }
}

export interface EquipAgentConnectionParams {
  agentId: string
  slug: string
  definitionVersion: number
  memberExposureAcknowledged: boolean
  /** agent-mcp-equipment PRP 01: undefined/null ⇒ write no `mcp_tool_grants` key (absent means every tool the connection has enabled). An array, including empty, replaces this agent's grant for `slug` only. */
  toolGrant?: string[] | null
}

/**
 * Wraps the security-definer `equip_agent_mcp_connection` RPC
 * (dapta-mcp-integration PRP 06, extended by agent-mcp-equipment PRP 01) —
 * the Blueprint hire/review flow's "Equip this agent" action, and now also
 * the create/hire equipment picker's per-tool grant. Unlike
 * `activateConnection`, this adds `slug` to exactly one agent's
 * `mcp_connection_ids` without touching any other agent's grant or the
 * connection's selected tools; it still bumps `definition_version` so it
 * and the connection-modal's full-replace save stay mutually exclusive
 * under concurrent use (a stale save fails `definition_conflict` instead
 * of silently erasing this grant).
 */
export async function equipAgentConnection(supabase: SupabaseClient, params: EquipAgentConnectionParams): Promise<{ slug: string; agentId: string; toolGrant: string[]; definitionVersion: number }> {
  const { data, error } = await supabase.rpc('equip_agent_mcp_connection', {
    p_agent_id: params.agentId,
    p_slug: params.slug,
    p_definition_version: params.definitionVersion,
    p_member_exposure_acknowledged: params.memberExposureAcknowledged,
    p_tool_grant: params.toolGrant ?? null,
  })
  if (error) {
    const known = /connection_not_found|connection_not_ready|definition_conflict|agent_not_found|member_exposure_ack_required|tool_not_enabled/.exec(error.message)?.[0]
    throw new Error(known ?? 'equip_failed')
  }
  return data as { slug: string; agentId: string; toolGrant: string[]; definitionVersion: number }
}

export interface RevokeAgentConnectionGrantParams {
  agentId: string
  slug: string
  definitionVersion: number
}

/**
 * Wraps `revoke_agent_mcp_connection_grant` (PRP 02) — the inverse of
 * `equipAgentConnection`: removes `slug` from exactly one agent's
 * `mcp_connection_ids` and clears that agent's `mcp_tool_grants[slug]`
 * entry, touching no other agent's grant and no other connection.
 */
export async function revokeAgentConnectionGrant(supabase: SupabaseClient, params: RevokeAgentConnectionGrantParams): Promise<{ slug: string; agentId: string; definitionVersion: number }> {
  const { data, error } = await supabase.rpc('revoke_agent_mcp_connection_grant', {
    p_agent_id: params.agentId,
    p_slug: params.slug,
    p_definition_version: params.definitionVersion,
  })
  if (error) {
    const known = /connection_not_found|definition_conflict|agent_not_found/.exec(error.message)?.[0]
    throw new Error(known ?? 'revoke_failed')
  }
  return data as { slug: string; agentId: string; definitionVersion: number }
}

interface AgentEquipmentAgentRow {
  id: string
  mcp_connection_ids: string[] | null
  mcp_tool_grants: Record<string, string[]> | null
}

interface AgentEquipmentConnectionSupabaseRow {
  id: string
  provider: string
  display_name: string
  allowed_tools: string[] | null
  tool_policy_map: Record<string, ToolPolicy> | null
  definition_version: number
}

async function fetchActiveEquipmentConnections(supabase: SupabaseClient): Promise<AgentEquipmentConnectionRow[]> {
  const { data: connectionRows, error: connectionError } = await supabase
    .from('mcp_connections')
    .select('id, provider, display_name, allowed_tools, tool_policy_map, definition_version')
    .eq('is_active', true)
  if (connectionError) throw connectionError

  return ((connectionRows ?? []) as AgentEquipmentConnectionSupabaseRow[]).map((row) => ({
    id: row.id,
    provider: row.provider,
    displayName: row.display_name,
    allowedTools: row.allowed_tools ?? [],
    toolPolicyMap: row.tool_policy_map ?? {},
    definitionVersion: row.definition_version,
  }))
}

/**
 * PRP 02 — the create/hire equipment picker's read model: one agent's
 * standing across every *active* connection, not only ones it already
 * holds. Returns `null` when the agent id doesn't exist, mirroring
 * `getSafeConnection`'s own not-found convention.
 */
export async function getAgentEquipment(supabase: SupabaseClient, agentId: string): Promise<SafeAgentEquipment | null> {
  const { data: agentRow, error: agentError } = await supabase
    .from('agent_fleet_config')
    .select('id, mcp_connection_ids, mcp_tool_grants')
    .eq('id', agentId)
    .maybeSingle()
  if (agentError) throw agentError
  if (!agentRow) return null
  const agent = agentRow as AgentEquipmentAgentRow

  const connections = await fetchActiveEquipmentConnections(supabase)
  return projectAgentEquipment(agent.id, agent.mcp_connection_ids ?? [], agent.mcp_tool_grants ?? {}, connections)
}

/**
 * PRP 03 — the *create* form's picker has no agent id yet to key
 * `getAgentEquipment` on (the row doesn't exist until the owner submits).
 * Same connection query, projected through the same pure function with an
 * empty grant set, so every connection reads `isGranted: false` — exactly
 * what a not-yet-created agent's equipment looks like. The placeholder
 * agentId in the result is discarded by callers; only `.connections` matters
 * here.
 */
export async function getEquipmentCatalog(supabase: SupabaseClient): Promise<SafeAgentEquipment['connections']> {
  const connections = await fetchActiveEquipmentConnections(supabase)
  return projectAgentEquipment('', [], {}, connections).connections
}

export interface SetAgentEquipmentConnectionInput {
  slug: string
  /** null ⇒ full grant (every workspace-enabled tool); array ⇒ narrow to exactly these. */
  tools: string[] | null
  definitionVersion: number
}

export interface RevokeAgentEquipmentConnectionInput {
  slug: string
  definitionVersion: number
}

export interface SetAgentEquipmentParams {
  agentId: string
  /** Connections to grant or re-narrow. Explicit — a connection this agent already holds that is simply absent from this list is left untouched, never implicitly revoked (see `revoke` for that). */
  connections: SetAgentEquipmentConnectionInput[]
  /** Connections to fully un-equip this agent from. */
  revoke?: RevokeAgentEquipmentConnectionInput[]
  memberExposureAcknowledged?: boolean
}

/**
 * PRP 02 — the equipment picker's write path, replacing the Dapta-specific
 * `POST /api/mcp/providers/dapta/equip` for every provider. Both `connections`
 * and `revoke` are explicit lists, not a full-desired-state diff against
 * current rows: a caller that only ever sends one connection (like the old
 * Dapta route, kept as a thin delegate) must never risk un-equipping every
 * other connection this agent holds just because it wasn't mentioned.
 *
 * Sequential, not a single transaction — each RPC call already carries its
 * own row lock and `definition_version` check, and a partial failure midway
 * leaves the agent equipped exactly as far as it got rather than rolling
 * back grants a human already confirmed on-screen; the caller sees which
 * connection failed from the thrown error.
 */
export async function setAgentEquipment(supabase: SupabaseClient, params: SetAgentEquipmentParams): Promise<SafeAgentEquipment> {
  for (const input of params.connections) {
    await equipAgentConnection(supabase, {
      agentId: params.agentId,
      slug: input.slug,
      definitionVersion: input.definitionVersion,
      memberExposureAcknowledged: params.memberExposureAcknowledged ?? false,
      toolGrant: input.tools,
    })
  }
  for (const input of params.revoke ?? []) {
    await revokeAgentConnectionGrant(supabase, {
      agentId: params.agentId,
      slug: input.slug,
      definitionVersion: input.definitionVersion,
    })
  }

  const equipment = await getAgentEquipment(supabase, params.agentId)
  if (!equipment) throw new Error('agent_not_found')
  return equipment
}
