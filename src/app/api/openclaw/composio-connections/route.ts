import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { decryptConnectionSecret } from '@/lib/custom-actions/crypto'

export const runtime = 'nodejs'

function authorized(request: Request): boolean {
  const expected = process.env.OPENCLAW_GATEWAY_TOKEN
  return Boolean(expected && request.headers.get('authorization')?.replace('Bearer ', '') === expected)
}

interface ActiveConnectionRow {
  id: string
  display_name: string
  allowed_tools: string[] | null
  is_mutating_map: Record<string, boolean> | null
  definition_version: number
  mcp_url_ciphertext: string | null
  mcp_url_iv: string | null
  mcp_url_tag: string | null
  mcp_headers_ciphertext: string | null
  mcp_headers_iv: string | null
  mcp_headers_tag: string | null
  secret_key_version: number
}

// GET /api/openclaw/composio-connections — the daemon's own read (PRP 05),
// bearer OPENCLAW_GATEWAY_TOKEN, mirroring /api/openclaw/agents-config and
// /api/openclaw/custom-actions-config. Unlike those two, this route DOES
// hand the daemon decrypted bearer-grade material (the Composio session's
// MCP url + headers) — the SDK connects to that URL directly as a remote
// http MCP server, so there is no app-side proxy step the way Connected
// Actions has one. Decrypts server-side at request time; nothing here is
// ever written to disk on either side (epic README containment rule 2, and
// this PRP's own "memory only" rule on the daemon's side of the fetch).
export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const supabase = createServiceClient()
    const { data, error } = await supabase
      .from('composio_connections')
      .select('id, display_name, allowed_tools, is_mutating_map, definition_version, mcp_url_ciphertext, mcp_url_iv, mcp_url_tag, mcp_headers_ciphertext, mcp_headers_iv, mcp_headers_tag, secret_key_version')
      .eq('is_active', true)
    if (error) throw error

    const key = process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY
    const connections = (data as ActiveConnectionRow[] ?? []).flatMap((row) => {
      if (!row.mcp_url_ciphertext || !row.mcp_url_iv || !row.mcp_url_tag
        || !row.mcp_headers_ciphertext || !row.mcp_headers_iv || !row.mcp_headers_tag) {
        return []
      }
      try {
        const mcpUrl = decryptConnectionSecret(
          { ciphertext: row.mcp_url_ciphertext, iv: row.mcp_url_iv, tag: row.mcp_url_tag, keyVersion: row.secret_key_version },
          key,
        )
        const mcpHeaders = JSON.parse(decryptConnectionSecret(
          { ciphertext: row.mcp_headers_ciphertext, iv: row.mcp_headers_iv, tag: row.mcp_headers_tag, keyVersion: row.secret_key_version },
          key,
        )) as Record<string, string>
        const allowedTools = row.allowed_tools ?? []
        const mutatingMap = row.is_mutating_map ?? {}
        return [{
          slug: row.id,
          serverName: row.id,
          displayName: row.display_name,
          mcpUrl,
          mcpHeaders,
          allowedTools,
          mutatingTools: allowedTools.filter((tool) => mutatingMap[tool] === true),
          definitionVersion: row.definition_version,
        }]
      } catch {
        // A single broken envelope (bad key, corrupted row) must not take
        // down every other connection's availability — skip it, the same
        // "absent key ⇒ absent feature" containment rule applied per-row.
        return []
      }
    })

    return NextResponse.json({ connections })
  } catch {
    return NextResponse.json({ error: 'config_read_failed' }, { status: 500 })
  }
}
