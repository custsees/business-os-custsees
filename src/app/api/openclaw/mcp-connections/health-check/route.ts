import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { runMcpConnectionHealthChecks } from '@/lib/mcp-connections/health'
import { runDaptaDriftCheck } from '@/lib/mcp-connections/drift'

export const runtime = 'nodejs'

function authorized(request: NextRequest): boolean {
  const expected = process.env.OPENCLAW_GATEWAY_TOKEN
  return Boolean(expected && request.headers.get('authorization')?.replace('Bearer ', '') === expected)
}

// POST /api/openclaw/mcp-connections/health-check — the daemon's
// `check_mcp_connections_health` tool calls this once a day (dapta-mcp-
// integration PRP 05). A thin trigger on the daemon side by design: all the
// actual probing (Dapta's validateDaptaKey, Composio's connected-account
// status check) and drift discovery run here, where the decrypted
// connection material and each provider's own client code already live —
// the daemon never needs its own MCP client just to run a health check.
export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const encryptionKey = process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY

  const health = await runMcpConnectionHealthChecks(supabase, encryptionKey).catch((err) => {
    return [{ slug: 'unknown', provider: 'unknown', ok: false, deactivated: false, error: err instanceof Error ? err.message : 'health_check_failed' }]
  })

  // Drift is Dapta-only (PRP 05's own scope) and only meaningful for a
  // connection the health pass just confirmed is still genuinely reachable
  // — running it against a connection health just deactivated would only
  // produce a confusing second failure for the same underlying cause.
  const daptaHealthy = health.some((h) => h.provider === 'dapta' && h.ok && !h.deactivated)
  const drift = daptaHealthy ? await runDaptaDriftCheck(supabase).catch(() => null) : null

  const anyDeactivated = health.some((h) => 'deactivated' in h && h.deactivated)
  const driftChanged = drift?.decision?.changed ?? false
  if (anyDeactivated || driftChanged) {
    await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
  }

  return NextResponse.json({ ok: true, health, drift })
}
