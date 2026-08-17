import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { createServiceClient } from '@/lib/supabase/service'
import { getSafeConnection } from '@/lib/mcp-connections/repository'
import { getDaptaConnectionForConfiguration } from '@/lib/mcp-connections/providers/dapta/repository'
import { listLiveDaptaTools } from '@/lib/mcp-connections/providers/dapta/discovery'
import { DAPTA_PACKS, computeDefaultDaptaAllowedTools } from '@/lib/mcp-connections/providers/dapta/packs'

export const runtime = 'nodejs'

async function requireOwnerOrAdmin(): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  const role = await getUserRole(user.id)
  if (role !== 'owner' && role !== 'admin') {
    return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { ok: true }
}

// GET /api/mcp/providers/dapta/tools — the configuration modal's own read
// model: live-discovered tools (server-computed policy, never Dapta's
// absent risk annotations), the pack catalog, the server-computed default
// selection for a never-activated connection, and the connection's current
// grant state. Mirrors GET /api/composio/toolkits/[slug]/tools +
// GET /api/composio/connections/[slug] loaded together by AppActionsModal —
// bundled into one response here since Dapta has exactly one connection.
export async function GET() {
  const auth = await requireOwnerOrAdmin()
  if (!auth.ok) return auth.response

  const supabase = createServiceClient()
  const forConfig = await getDaptaConnectionForConfiguration(supabase)
  if (!forConfig) {
    return NextResponse.json({ error: 'connection_not_found' }, { status: 404 })
  }
  if (forConfig.state !== 'connected') {
    return NextResponse.json({ error: 'connection_not_ready' }, { status: 409 })
  }

  const tools = await listLiveDaptaTools(forConfig.apiKey)
  const connection = await getSafeConnection(supabase, 'dapta')

  return NextResponse.json({
    connection,
    tools,
    packs: DAPTA_PACKS.map((pack) => ({ id: pack.id, tools: pack.tools, defaultOn: pack.defaultOn, sensitive: pack.sensitive })),
    defaultAllowedTools: computeDefaultDaptaAllowedTools(),
  })
}
