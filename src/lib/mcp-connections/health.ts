import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getComposioInstallationUserId, getConnectionHealthState, updateConnectionHealth } from './repository'
import { listActiveRuntimeConnections } from './runtime-projection'
import { DaptaConnectError, validateDaptaKey } from './providers/dapta/connect'
import { DAPTA_API_KEY_HEADER } from './providers/dapta/constants'
import { findLatestConnectedAccount } from '@/lib/composio/connect'
import { decideHealthUpdate, type ProbeOutcome } from './health-decision'

export type { HealthClassification, ProbeOutcome, HealthUpdateDecision } from './health-decision'
export { decideHealthUpdate } from './health-decision'

/**
 * Daily provider-neutral health check (dapta-mcp-integration PRP 05) — run
 * from the daemon's `check_mcp_connections_health` cron tool, which is a
 * thin trigger: this module does the actual work app-side, where the
 * decrypted connection material and each provider's own client code
 * (Dapta's `connect.ts`, Composio's `connect.ts`) already live.
 *
 * Consecutive-failure counting is deliberately NOT a stored procedure: this
 * runs once a day, single-threaded, one row per connection — there is no
 * concurrent-writer race the way `activate_mcp_connection`'s grant write
 * has, so a security-definer transaction would add ceremony without a real
 * correctness need.
 */

/**
 * Dapta contract (epic README, verified 2026-08-13): `initialize`/`tools/list`
 * succeed even for an invalid key — only the workspace-scoped read
 * (`list_agents`) is a real credential test. `validateDaptaKey` already
 * implements exactly this sequence (PRP 02); reused verbatim rather than a
 * second bespoke probe.
 */
async function probeDapta(mcpHeaders: Record<string, string>): Promise<ProbeOutcome> {
  const apiKey = mcpHeaders[DAPTA_API_KEY_HEADER]
  if (!apiKey) return { ok: false, classification: 'auth', errorCode: 'missing_credential' }
  try {
    await validateDaptaKey(apiKey)
    return { ok: true }
  } catch (err) {
    if (err instanceof DaptaConnectError) {
      // invalid_key is the only genuine credential failure; protocol_mismatch
      // and dapta_unavailable are operational anomalies on Dapta's side, not
      // evidence the stored key stopped working — never deactivate for those.
      return { ok: false, classification: err.code === 'invalid_key' ? 'auth' : 'transient', errorCode: err.code }
    }
    return { ok: false, classification: 'transient', errorCode: 'unknown' }
  }
}

/**
 * "A provider-supported session-status check if it proves the same
 * credential path" (PRP 05) — `findLatestConnectedAccount` is exactly that:
 * it already exists (mcp-app-connections epic) and asks Composio directly
 * whether the connected account behind this session is still active,
 * without calling any actual toolkit action (mutating or otherwise).
 */
async function probeComposio(userId: string, toolkitSlug: string): Promise<ProbeOutcome> {
  try {
    const account = await findLatestConnectedAccount(userId, toolkitSlug)
    if (!account) return { ok: false, classification: 'transient', errorCode: 'account_not_found' }
    if (account.status === 'ACTIVE') return { ok: true }
    if (account.status === 'EXPIRED' || account.status === 'REVOKED' || account.status === 'FAILED') {
      return { ok: false, classification: 'auth', errorCode: account.status.toLowerCase() }
    }
    // INITIALIZING/INITIATED/INACTIVE on an already-activated connection is
    // an unexpected transient state, not proof the credential itself failed.
    return { ok: false, classification: 'transient', errorCode: account.status.toLowerCase() }
  } catch {
    return { ok: false, classification: 'transient', errorCode: 'composio_unavailable' }
  }
}

export interface HealthCheckSummary {
  slug: string
  provider: string
  ok: boolean
  deactivated: boolean
  skipped?: true
}

async function checkOne(
  supabase: SupabaseClient,
  connection: { slug: string; provider: string; mcpHeaders: Record<string, string> },
  providerConnectionKeyBySlug: ReadonlyMap<string, string>,
  composioUserId: string | null,
): Promise<HealthCheckSummary> {
  const outcome = connection.provider === 'dapta'
    ? await probeDapta(connection.mcpHeaders)
    : connection.provider === 'composio' && composioUserId
      ? await probeComposio(composioUserId, providerConnectionKeyBySlug.get(connection.slug) ?? connection.slug)
      : { ok: false, classification: 'transient' as const, errorCode: 'unsupported_provider' }

  const current = await getConnectionHealthState(supabase, connection.slug)
  if (!current) return { slug: connection.slug, provider: connection.provider, ok: outcome.ok, deactivated: false, skipped: true }

  const decision = decideHealthUpdate(current, outcome)
  await updateConnectionHealth(supabase, connection.slug, decision)
  return { slug: connection.slug, provider: connection.provider, ok: outcome.ok, deactivated: decision.deactivate }
}

/**
 * Runs every active connection's probe independently — one provider's
 * outage (or a single connection's bad state) must never prevent the
 * others from being checked (PRP 05's own "provider failure isolation"
 * requirement). Never throws for a single connection's failure; only a
 * genuine infrastructure problem (Supabase unreachable for the initial
 * list) propagates.
 */
export async function runMcpConnectionHealthChecks(supabase: SupabaseClient, encryptionKey: string | undefined): Promise<HealthCheckSummary[]> {
  const connections = await listActiveRuntimeConnections(supabase, encryptionKey)
  if (connections.length === 0) return []

  const { data: keyRows } = await supabase.from('mcp_connections').select('id, provider_connection_key').in('id', connections.map((c) => c.slug))
  const providerConnectionKeyBySlug = new Map((keyRows ?? []).map((row: { id: string; provider_connection_key: string }) => [row.id, row.provider_connection_key]))

  const composioUserId = connections.some((c) => c.provider === 'composio')
    ? await getComposioInstallationUserId(supabase).catch(() => null)
    : null

  const results: HealthCheckSummary[] = []
  for (const connection of connections) {
    try {
      results.push(await checkOne(supabase, connection, providerConnectionKeyBySlug, composioUserId))
    } catch {
      // A single connection's probe throwing (network blip, malformed row)
      // must not stop the rest of the fleet's checks from running.
      results.push({ slug: connection.slug, provider: connection.provider, ok: false, deactivated: false, skipped: true })
    }
  }
  return results
}
