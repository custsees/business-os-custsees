import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { isComposioConfigured } from '@/lib/composio/client'
import { listToolkitTools, ToolkitNotCuratedError } from '@/lib/composio/catalog'

interface Params {
  params: Promise<{ slug: string }>
}

// GET /api/composio/toolkits/[slug]/tools — a connected app's individual
// actions, for the PRP 04 action-selection modal. 404s on any slug outside
// the curated shortlist (decision 11) BEFORE calling Composio — the
// shortlist is a server-side gate, not a display filter (PRP 01's own
// design note).
export async function GET(_request: Request, { params }: Params) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (!isComposioConfigured()) {
    return NextResponse.json({ error: 'composio_unavailable' }, { status: 404 })
  }

  const { slug } = await params
  try {
    const tools = await listToolkitTools(slug)
    return NextResponse.json({ slug, tools })
  } catch (err) {
    if (err instanceof ToolkitNotCuratedError) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }
    throw err
  }
}
