import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getUserRole } from '@/lib/auth-utils'
import { getModuleState } from '@/lib/modules'
import { BUCKET } from '../../route'

// GET /api/finanzas/documents/[id]/url — a short-lived signed URL for the
// original PDF (family-finance epic, PRP 02).
//
// The bucket is private and has no storage policies, so this service-role
// signed URL is the ONLY way to read the bytes.
//
// SECURITY: a signed URL is a bearer capability — anyone holding it can read a
// bank statement until it expires. It must never be logged. Callers log the
// document id instead (see PRP 03's daemon tools).
const SIGNED_URL_TTL_SECONDS = 600 // 10 min: long enough to download, short enough to matter

async function isAuthorized(request: Request): Promise<boolean> {
  const expected = process.env.OPENCLAW_GATEWAY_TOKEN
  const header = request.headers.get('authorization')
  if (expected && header?.replace('Bearer ', '') === expected) return true
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  const role = await getUserRole(user.id)
  return role === 'owner' || role === 'admin'
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAuthorized(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { enabled } = await getModuleState('finances')
  if (!enabled) {
    return NextResponse.json({ error: 'The finances module is disabled for this installation' }, { status: 404 })
  }

  const { id } = await ctx.params
  const service = createServiceClient()

  const { data: row } = await service
    .from('finance_documents')
    .select('storage_path, file_name')
    .eq('id', id)
    .maybeSingle()
  if (!row) return NextResponse.json({ error: 'Document not found' }, { status: 404 })

  const { data, error } = await service.storage
    .from(BUCKET)
    .createSignedUrl(row.storage_path as string, SIGNED_URL_TTL_SECONDS)
  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: error?.message ?? 'Could not sign the document URL' }, { status: 500 })
  }

  return NextResponse.json({
    url: data.signedUrl,
    file_name: row.file_name,
    expires_in: SIGNED_URL_TTL_SECONDS,
  })
}
