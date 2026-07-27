import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getUserRole } from '@/lib/auth-utils'
import { getModuleState } from '@/lib/modules'
import { BUCKET, toDocumentPayload } from '../route'

// /api/finanzas/documents/[id] (family-finance epic, PRP 02)
//
//   GET    → one row INCLUDING its markdown rendition. This is the cheap
//            re-read path: PRP 03's re-runs structure stored text instead of
//            fetching and re-reading the PDF.
//   DELETE → the correction path. A statement that imported wrong needs a way
//            back, and there wasn't one.

async function authRole(request: Request): Promise<'bearer' | 'owner' | 'admin' | null> {
  const expected = process.env.OPENCLAW_GATEWAY_TOKEN
  const header = request.headers.get('authorization')
  if (expected && header?.replace('Bearer ', '') === expected) return 'bearer'
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const role = await getUserRole(user.id)
  return role === 'owner' || role === 'admin' ? role : null
}

async function moduleOff(): Promise<NextResponse | null> {
  const { enabled } = await getModuleState('finances')
  return enabled
    ? null
    : NextResponse.json({ error: 'The finances module is disabled for this installation' }, { status: 404 })
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await authRole(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const off = await moduleOff()
  if (off) return off

  const { id } = await ctx.params
  const service = createServiceClient()

  const { data: row, error } = await service.from('finance_documents').select('*').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!row) return NextResponse.json({ error: 'Document not found' }, { status: 404 })

  const [{ count }, { data: account }] = await Promise.all([
    service
      .from('finance_movements')
      .select('*', { count: 'exact', head: true })
      .eq('source_document_id', id),
    row.account_id
      ? service.from('finance_accounts').select('name').eq('id', row.account_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  return NextResponse.json({
    document: toDocumentPayload(row, count ?? 0, account?.name as string | undefined, true),
  })
}

export async function DELETE(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const role = await authRole(request)
  if (!role) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  // Owner only — deleting a statement destroys ledger rows. Admins operate the
  // finances; retracting recorded history is the owner's call.
  if (role === 'admin') {
    return NextResponse.json({ error: 'Only the owner can delete a statement and its movements' }, { status: 403 })
  }
  const off = await moduleOff()
  if (off) return off

  const { id } = await ctx.params
  const service = createServiceClient()

  const { data: row } = await service
    .from('finance_documents')
    .select('id, storage_path, file_name')
    .eq('id', id)
    .maybeSingle()
  if (!row) return NextResponse.json({ error: 'Document not found' }, { status: 404 })

  // Hard-delete the movements this document produced. This does NOT violate
  // the append-only rule: those rows were machine-imported from a document
  // now being retracted, not facts a human asserted. `is_correction` exists
  // for amounts someone stated and later corrected — a different case.
  const { count: movementCount } = await service
    .from('finance_movements')
    .select('*', { count: 'exact', head: true })
    .eq('source_document_id', id)

  const { error: mvError } = await service.from('finance_movements').delete().eq('source_document_id', id)
  if (mvError) return NextResponse.json({ error: mvError.message }, { status: 500 })

  const { error: docError } = await service.from('finance_documents').delete().eq('id', id)
  if (docError) return NextResponse.json({ error: docError.message }, { status: 500 })

  // Best-effort: a leftover object is harmless (private bucket, no row points
  // at it), whereas failing the whole delete over it would strand the caller.
  await service.storage.from(BUCKET).remove([row.storage_path as string])

  return NextResponse.json({ ok: true, deleted_movements: movementCount ?? 0, file_name: row.file_name })
}
