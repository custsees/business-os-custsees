import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { revokeConnectedAccount } from '@/lib/composio/connect'
import { getConnectionForDisconnect, markConnectionRevoked } from '@/lib/composio/connections'

interface Params {
  params: Promise<{ slug: string }>
}

// DELETE /api/composio/connections/[slug] — disconnect. Order matters
// (epic ground truth): revoke at Composio BEFORE writing the local row, so
// a failed remote revoke never leaves the row saying `revoked` while
// Composio still holds a live token.
export async function DELETE(_request: Request, { params }: Params) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { slug } = await params
  const supabase = createServiceClient()
  const connection = await getConnectionForDisconnect(supabase, slug)
  if (!connection) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  if (connection.connectedAccountId) {
    try {
      await revokeConnectedAccount(connection.connectedAccountId)
    } catch {
      return NextResponse.json({ error: 'revoke_failed' }, { status: 502 })
    }
  }

  await markConnectionRevoked(supabase, slug)
  return NextResponse.json({ ok: true })
}
