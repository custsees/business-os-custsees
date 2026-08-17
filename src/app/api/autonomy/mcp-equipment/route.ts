import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getUserRole } from '@/lib/auth-utils'
import { listSafeMcpConnectionsForDeck } from '@/lib/mcp-connections/deck-projection'

/**
 * GET /api/autonomy/mcp-equipment — dapta-mcp-integration PRP 06. The one
 * MCP-connection read any signed-in role can reach: `/autonomia`'s Blueprint
 * drawer Equipment section is visible to members (the board itself is
 * shared/read for everyone, same as GET /api/autonomy/state), unlike
 * `/api/deck/overview` (owner/admin only — "the deck exposes the whole
 * installation"). A member's response is filtered to connections reachable
 * through at least one agent visible to their role, with directAgentIds
 * trimmed the same way — "no key/tool internals for member sessions," per
 * the PRP's own honesty rules; owner/admin gets the full projection.
 */
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const role = await getUserRole(user.id)
  if (!role) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const service = createServiceClient()
  const connections = await listSafeMcpConnectionsForDeck(service, { visibleToRole: role as 'owner' | 'admin' | 'member' })
  return NextResponse.json({ connections })
}
