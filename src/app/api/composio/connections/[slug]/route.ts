import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { revokeConnectedAccount } from '@/lib/composio/connect'
import { getConnectionForDisconnect, getSafeConnection, markConnectionRevoked } from '@/lib/mcp-connections/repository'
import { listToolkitTools } from '@/lib/composio/catalog'
import { computeDefaultAllowedTools } from '@/features/mcp-connections/lib/defaults'

interface Params {
  params: Promise<{ slug: string }>
}

// GET /api/composio/connections/[slug] — the action modal's read model
// (PRP 04). Never the URL, never the headers, never any ciphertext.
//
// A connection that has reached `connected` but was never configured
// (allowedTools empty, never activated) comes back with allowedTools
// pre-filled to the curated safe default — computed here, not in the
// component, per this PRP's own "precomputed server-side" instruction.
// This is a read: it never persists the computed default and never mints a
// session on its own. Reaching a genuinely "working" connection (decision 6:
// explicit grants only) still requires one deliberate Save in the modal —
// see this PRP's status notes for why a literal "persist immediately on
// open" reading was not implemented as an unconfirmed background Composio
// call triggered by opening a page.
export async function GET(_request: Request, { params }: Params) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { slug } = await params
  const supabase = createServiceClient()
  const connection = await getSafeConnection(supabase, slug)
  if (!connection) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  if (connection.state === 'connected' && !connection.isActive && connection.allowedTools.length === 0) {
    try {
      const tools = await listToolkitTools(slug)
      connection.allowedTools = computeDefaultAllowedTools(tools)
    } catch {
      // A Composio hiccup on a read still opens the modal — just with an
      // empty list the customer has to fill in themselves.
    }
  }

  return NextResponse.json({ connection })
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
