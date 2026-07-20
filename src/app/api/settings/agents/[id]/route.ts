import { NextRequest, NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { forwardToDaemon } from '@/lib/daemon-proxy'

// PUT /api/settings/agents/:id — partial patch, forwarded to the daemon's
// PUT /agents/:id (validation/persistence/reload all live there).
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { id } = await params
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  return forwardToDaemon(`/agents/${encodeURIComponent(id)}`, { method: 'PUT', body })
}
