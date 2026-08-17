import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { decryptConnectionSecret } from '@/lib/custom-actions/crypto'
import type { EncryptedEnvelope } from '../../types'
import { getConnectionUsage } from '../../runs'
import { DAPTA_API_KEY_HEADER, DAPTA_PROVIDER_CONNECTION_KEY, DAPTA_PROVIDER_ID, DAPTA_SERVER_NAME } from './constants'
import type { DaptaProviderMetadata, DaptaSafeConnection } from './types'

const DAPTA_SLUG = 'dapta'
const DAPTA_DISPLAY_NAME = 'Dapta'

interface DaptaRow {
  id: string
  state: DaptaSafeConnection['state']
  is_active: boolean
  allowed_tools: string[] | null
  last_error_code: string | null
  mcp_url_ciphertext: string | null
  provider_metadata: Partial<DaptaProviderMetadata> | null
  consecutive_health_failures: number
  last_health_check_at: string | null
  last_health_ok: boolean | null
  configuration_review_required: boolean
}

/** Null when no Dapta connection has ever been attempted — a legitimate, common state, not an error. */
export async function getDaptaSafeConnection(supabase: SupabaseClient): Promise<DaptaSafeConnection | null> {
  const { data, error } = await supabase
    .from('mcp_connections')
    .select('id, state, is_active, allowed_tools, last_error_code, mcp_url_ciphertext, provider_metadata, consecutive_health_failures, last_health_check_at, last_health_ok, configuration_review_required')
    .eq('id', DAPTA_SLUG)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const row = data as DaptaRow

  const { count } = await supabase
    .from('agent_fleet_config')
    .select('id', { count: 'exact', head: true })
    .contains('mcp_connection_ids', [DAPTA_SLUG])

  const usage = await getConnectionUsage(supabase, DAPTA_SLUG)

  return {
    id: 'dapta',
    provider: 'dapta',
    state: row.state,
    isActive: row.is_active,
    endpointConfigured: Boolean(row.mcp_url_ciphertext),
    enabledToolCount: row.allowed_tools?.length ?? 0,
    grantedAgentCount: count ?? 0,
    serverVersion: row.provider_metadata?.serverVersion ?? null,
    lastValidatedAt: row.provider_metadata?.lastValidatedAt ?? null,
    lastErrorCode: row.last_error_code,
    consecutiveHealthFailures: row.consecutive_health_failures ?? 0,
    lastHealthCheckAt: row.last_health_check_at,
    lastHealthOk: row.last_health_ok,
    configurationReviewRequired: row.configuration_review_required ?? false,
    usage,
  }
}

/** First connect or a fresh reconnect after a prior failure/revoke — always lands `connected`/inactive; PRP 03's tool-and-grant step is what flips `is_active`. */
export async function upsertDaptaConnection(supabase: SupabaseClient, params: {
  mcpUrlEnvelope: EncryptedEnvelope
  mcpHeadersEnvelope: EncryptedEnvelope
  providerMetadata: DaptaProviderMetadata
}): Promise<void> {
  const { error } = await supabase.from('mcp_connections').upsert({
    id: DAPTA_SLUG,
    display_name: DAPTA_DISPLAY_NAME,
    provider: DAPTA_PROVIDER_ID,
    provider_connection_key: DAPTA_PROVIDER_CONNECTION_KEY,
    server_name: DAPTA_SERVER_NAME,
    state: 'connected',
    is_active: false,
    last_error_code: null,
    mcp_url_ciphertext: params.mcpUrlEnvelope.ciphertext,
    mcp_url_iv: params.mcpUrlEnvelope.iv,
    mcp_url_tag: params.mcpUrlEnvelope.tag,
    mcp_headers_ciphertext: params.mcpHeadersEnvelope.ciphertext,
    mcp_headers_iv: params.mcpHeadersEnvelope.iv,
    mcp_headers_tag: params.mcpHeadersEnvelope.tag,
    secret_key_version: params.mcpUrlEnvelope.keyVersion,
    provider_metadata: params.providerMetadata,
  }, { onConflict: 'id' })
  if (error) throw error
}

/** Test-before-swap rotation (PRP 02): caller has already validated the new key before this is called — this only ever replaces an envelope with one already proven to work. */
export async function rotateDaptaCredential(supabase: SupabaseClient, params: {
  mcpUrlEnvelope: EncryptedEnvelope
  mcpHeadersEnvelope: EncryptedEnvelope
  providerMetadata: DaptaProviderMetadata
}): Promise<{ notFound: boolean }> {
  const { data: current, error: readError } = await supabase
    .from('mcp_connections')
    .select('definition_version')
    .eq('id', DAPTA_SLUG)
    .maybeSingle()
  if (readError) throw readError
  if (!current) return { notFound: true }

  const { error } = await supabase
    .from('mcp_connections')
    .update({
      state: 'connected',
      last_error_code: null,
      mcp_url_ciphertext: params.mcpUrlEnvelope.ciphertext,
      mcp_url_iv: params.mcpUrlEnvelope.iv,
      mcp_url_tag: params.mcpUrlEnvelope.tag,
      mcp_headers_ciphertext: params.mcpHeadersEnvelope.ciphertext,
      mcp_headers_iv: params.mcpHeadersEnvelope.iv,
      mcp_headers_tag: params.mcpHeadersEnvelope.tag,
      secret_key_version: params.mcpUrlEnvelope.keyVersion,
      provider_metadata: params.providerMetadata,
      definition_version: (current.definition_version as number) + 1,
    })
    .eq('id', DAPTA_SLUG)
  if (error) throw error
  return { notFound: false }
}

export interface DaptaConnectionForConfiguration {
  state: DaptaSafeConnection['state']
  definitionVersion: number
  apiKey: string
  mcpUrlEnvelope: EncryptedEnvelope
  mcpHeadersEnvelope: EncryptedEnvelope
}

/**
 * Reads for the tools/configuration routes (PRP 03): unlike
 * `getDaptaSafeConnection`, this decrypts the stored header envelope to
 * recover the workspace key — needed to run live discovery and to
 * re-persist the same, already-validated endpoint/headers on save (Dapta has
 * no per-save provider call, unlike Composio's session mint/update — see
 * this PRP's own "Configuration API" step 9). Never returned to a browser;
 * callers must keep `apiKey` server-side only.
 */
export async function getDaptaConnectionForConfiguration(supabase: SupabaseClient): Promise<DaptaConnectionForConfiguration | null> {
  const { data, error } = await supabase
    .from('mcp_connections')
    .select('state, definition_version, mcp_url_ciphertext, mcp_url_iv, mcp_url_tag, mcp_headers_ciphertext, mcp_headers_iv, mcp_headers_tag, secret_key_version')
    .eq('id', DAPTA_SLUG)
    .maybeSingle()
  if (error) throw error
  if (!data) return null

  const row = data as {
    state: DaptaSafeConnection['state']
    definition_version: number
    mcp_url_ciphertext: string | null
    mcp_url_iv: string | null
    mcp_url_tag: string | null
    mcp_headers_ciphertext: string | null
    mcp_headers_iv: string | null
    mcp_headers_tag: string | null
    secret_key_version: number | null
  }
  if (!row.mcp_url_ciphertext || !row.mcp_url_iv || !row.mcp_url_tag
    || !row.mcp_headers_ciphertext || !row.mcp_headers_iv || !row.mcp_headers_tag) {
    return null
  }

  const keyVersion = row.secret_key_version ?? 1
  const mcpUrlEnvelope: EncryptedEnvelope = { ciphertext: row.mcp_url_ciphertext, iv: row.mcp_url_iv, tag: row.mcp_url_tag, keyVersion }
  const mcpHeadersEnvelope: EncryptedEnvelope = { ciphertext: row.mcp_headers_ciphertext, iv: row.mcp_headers_iv, tag: row.mcp_headers_tag, keyVersion }

  const encryptionKey = process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY
  const headers = JSON.parse(decryptConnectionSecret(mcpHeadersEnvelope, encryptionKey)) as Record<string, string>
  const apiKey = headers[DAPTA_API_KEY_HEADER]
  if (!apiKey) return null

  return {
    state: row.state,
    definitionVersion: row.definition_version,
    apiKey,
    mcpUrlEnvelope,
    mcpHeadersEnvelope,
  }
}

/** Wraps revoke_mcp_connection(text) — clears the local credential and every agent's grant in one transaction. Does not, and cannot, revoke the key at Dapta itself (decision 15). */
export async function revokeDaptaConnection(supabase: SupabaseClient): Promise<{ notFound: boolean }> {
  const { error } = await supabase.rpc('revoke_mcp_connection', { p_slug: DAPTA_SLUG })
  if (error) {
    if (error.message.includes('connection_not_found')) return { notFound: true }
    throw error
  }
  return { notFound: false }
}
