import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { getConnectionStatus } from '@/lib/mcp-connections/repository'

interface Params {
  params: Promise<{ slug: string }>
}

// GET /api/composio/connections/[slug]/status — polled by the client (PRP 03)
// while a card shows `pending`, on a bounded schedule (~10x2s) it owns.
export async function GET(_request: Request, { params }: Params) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { slug } = await params
  const supabase = createServiceClient()
  const status = await getConnectionStatus(supabase, slug)
  if (!status) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }
  return NextResponse.json(status)
}
