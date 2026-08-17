import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { listActiveRuntimeConnections } from '@/lib/mcp-connections/runtime-projection'

export const runtime = 'nodejs'

function authorized(request: Request): boolean {
  const expected = process.env.OPENCLAW_GATEWAY_TOKEN
  return Boolean(expected && request.headers.get('authorization')?.replace('Bearer ', '') === expected)
}

// GET /api/openclaw/mcp-connections — the daemon's own read
// (dapta-mcp-integration PRP 01 — was /api/openclaw/composio-connections,
// mcp-app-connections PRP 05), bearer OPENCLAW_GATEWAY_TOKEN, mirroring
// /api/openclaw/agents-config and /api/openclaw/custom-actions-config.
// Unlike those two, this route DOES hand the daemon decrypted bearer-grade
// material (each active connection's MCP url + headers, any provider) — the
// SDK connects to that URL directly as a remote http MCP server, so there is
// no app-side proxy step the way Connected Actions has one. Decrypts
// server-side at request time; nothing here is ever written to disk on
// either side.
export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const supabase = createServiceClient()
    const connections = await listActiveRuntimeConnections(supabase, process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY)
    return NextResponse.json({ connections })
  } catch {
    return NextResponse.json({ error: 'config_read_failed' }, { status: 500 })
  }
}
