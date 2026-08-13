import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { decryptConnectionSecret } from '@/lib/custom-actions/crypto'
import type { RuntimeMcpConnection, ToolPolicy } from './types'

/**
 * The active, decrypted daemon-facing projection (dapta-mcp-integration
 * PRP 01 — the read GET /api/openclaw/mcp-connections performs; was inlined
 * in that route's Composio-only predecessor,
 * /api/openclaw/composio-connections). Decrypts server-side at request time;
 * nothing here is ever written to disk on either side (memory-only on the
 * daemon's side of the fetch too — see daemon/src/agent/mcp-connections.ts).
 *
 * A per-connection timeout is deliberately NOT projected here: the daemon's
 * REMOTE_MCP_TOOL_TIMEOUT_MS stays a flat, already-bounded constant
 * (remote-mcp.ts) until a real second provider's latency profile is known —
 * introducing per-provider tuning against zero live Dapta data would be
 * speculative, not preservation.
 */

interface ActiveConnectionRow {
  id: string
  provider: string
  server_name: string
  display_name: string
  allowed_tools: string[] | null
  tool_policy_map: Record<string, ToolPolicy> | null
  definition_version: number
  mcp_url_ciphertext: string | null
  mcp_url_iv: string | null
  mcp_url_tag: string | null
  mcp_headers_ciphertext: string | null
  mcp_headers_iv: string | null
  mcp_headers_tag: string | null
  secret_key_version: number
}

export async function listActiveRuntimeConnections(supabase: SupabaseClient, encryptionKey: string | undefined): Promise<RuntimeMcpConnection[]> {
  const { data, error } = await supabase
    .from('mcp_connections')
    .select('id, provider, server_name, display_name, allowed_tools, tool_policy_map, definition_version, mcp_url_ciphertext, mcp_url_iv, mcp_url_tag, mcp_headers_ciphertext, mcp_headers_iv, mcp_headers_tag, secret_key_version')
    .eq('is_active', true)
  if (error) throw error

  return (data as ActiveConnectionRow[] ?? []).flatMap((row) => {
    if (!row.mcp_url_ciphertext || !row.mcp_url_iv || !row.mcp_url_tag
      || !row.mcp_headers_ciphertext || !row.mcp_headers_iv || !row.mcp_headers_tag) {
      return []
    }
    try {
      const mcpUrl = decryptConnectionSecret(
        { ciphertext: row.mcp_url_ciphertext, iv: row.mcp_url_iv, tag: row.mcp_url_tag, keyVersion: row.secret_key_version },
        encryptionKey,
      )
      const mcpHeaders = JSON.parse(decryptConnectionSecret(
        { ciphertext: row.mcp_headers_ciphertext, iv: row.mcp_headers_iv, tag: row.mcp_headers_tag, keyVersion: row.secret_key_version },
        encryptionKey,
      )) as Record<string, string>
      return [{
        slug: row.id,
        provider: row.provider,
        serverName: row.server_name,
        displayName: row.display_name,
        mcpUrl,
        mcpHeaders,
        allowedTools: row.allowed_tools ?? [],
        toolPolicyMap: row.tool_policy_map ?? {},
        definitionVersion: row.definition_version,
      } satisfies RuntimeMcpConnection]
    } catch {
      // A single broken envelope (bad key, corrupted row) must not take down
      // every other connection's availability — skip it, the same "absent
      // key ⇒ absent feature" containment rule applied per-row.
      return []
    }
  })
}
