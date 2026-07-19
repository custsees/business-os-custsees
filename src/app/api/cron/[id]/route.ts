import { NextRequest, NextResponse } from 'next/server'
import { isCronOwnerOrAdmin } from '@/lib/cron-auth'
import { forwardCronMutation } from '@/lib/cron-daemon-proxy'

// Edita un job existente. Body = patch parcial (nunca `id` -- inmutable, lo
// rechaza el daemon si no coincide con el de la URL).
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isCronOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { id } = await params
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  return forwardCronMutation(`/schedule/${encodeURIComponent(id)}`, { method: 'PUT', body })
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isCronOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { id } = await params
  return forwardCronMutation(`/schedule/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
