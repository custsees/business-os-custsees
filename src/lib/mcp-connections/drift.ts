import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { listLiveDaptaTools } from './providers/dapta/discovery'
import { getDaptaConnectionForConfiguration } from './providers/dapta/repository'
import { computeDaptaDrift, type DaptaDriftDecision, type StoredDaptaTool } from './drift-decision'

export type { StoredDaptaTool, DaptaDriftDecision } from './drift-decision'
export { computeDaptaDrift } from './drift-decision'

export interface DriftCheckResult {
  ranAt: string
  decision: DaptaDriftDecision | null
  skippedReason?: 'not_connected' | 'credential_unavailable'
}

/** Runs discovery + drift-decision.ts's pure decision against the real Dapta connection, then persists (fingerprint/discovered-tools always; allowed_tools/review-flag only when something actually drifted). Never widens anything. */
export async function runDaptaDriftCheck(supabase: SupabaseClient): Promise<DriftCheckResult> {
  const forConfig = await getDaptaConnectionForConfiguration(supabase)
  if (!forConfig || forConfig.state !== 'connected') {
    return { ranAt: new Date().toISOString(), decision: null, skippedReason: 'not_connected' }
  }

  const { data: row, error } = await supabase
    .from('mcp_connections')
    .select('allowed_tools, catalog_fingerprint, last_discovered_tools')
    .eq('id', 'dapta')
    .maybeSingle()
  if (error) throw error
  if (!row) return { ranAt: new Date().toISOString(), decision: null, skippedReason: 'not_connected' }

  const liveTools = await listLiveDaptaTools(forConfig.apiKey)
  const decision = computeDaptaDrift({
    allowedTools: (row.allowed_tools as string[] | null) ?? [],
    storedTools: (row.last_discovered_tools as StoredDaptaTool[] | null) ?? [],
    liveTools,
  })

  const update: Record<string, unknown> = {
    catalog_fingerprint: decision.fingerprint,
    last_discovered_at: new Date().toISOString(),
    last_discovered_tools: decision.liveTools.map((t) => ({ name: t.name, inputSchemaHash: t.inputSchemaHash, policy: t.policy })),
  }
  if (decision.changed) {
    update.allowed_tools = decision.nextAllowedTools
    update.configuration_review_required = decision.reviewRequired
  }
  const { error: updateError } = await supabase.from('mcp_connections').update(update).eq('id', 'dapta')
  if (updateError) throw updateError

  return { ranAt: new Date().toISOString(), decision }
}
