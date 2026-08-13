import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ComposioConnectionState, PublicToolkitConnection } from './types'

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
