import { NextRequest, NextResponse } from 'next/server'
import { requireDeckUser } from '@/lib/deck-auth'
import { createServiceClient } from '@/lib/supabase/service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PAGE_SIZE_MAX = 100

/**
 * Historial completo de conversaciones (Supabase), paginado — la vista
 * Sessions del deck (PRP-05) lo consume; el inventario del daemon aporta la
 * otra mitad (transcripts SDK + resumable) vía /api/deck/overview.
 */
export async function GET(req: NextRequest) {
  const { error } = await requireDeckUser()
  if (error) return error

  const params = req.nextUrl.searchParams
  const limit = Math.min(Number(params.get('limit') ?? 50) || 50, PAGE_SIZE_MAX)
  const offset = Math.max(Number(params.get('offset') ?? 0) || 0, 0)
  const source = params.get('source')
  const status = params.get('status')

  const supabase = createServiceClient()
  let query = supabase
    .from('conversations')
    .select('id, run_id, prompt, response, source, status, error, usage, started_at, ended_at, created_at, agent_id', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)
  if (source) query = query.eq('source', source)
  if (status) query = query.eq('status', status)

  const { data, count, error: dbError } = await query
  if (dbError) {
    return NextResponse.json({ error: dbError.message }, { status: 500 })
  }
  return NextResponse.json({ sessions: data ?? [], total: count ?? 0, limit, offset })
}
