import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireDeckAccess } from '@/lib/deck-auth'
import { createServiceClient } from '@/lib/supabase/service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_LIMIT = 20

export interface RecallHit {
  id: string
  runId: string
  agentId: string | null
  source: string
  status: string
  createdAt: string
  rank: number
  promptSnippet: string
  responseSnippet: string
}

/**
 * Recall keyword search (PRP-06). Dual auth: browser (owner/admin session,
 * used by the deck's Recall view) or the daemon's `search_history` tool
 * (shared bearer, server-to-server) — see requireDeckAccess. Both hit the
 * same ranked search_conversations() SQL function (websearch_to_tsquery +
 * ts_rank + ts_headline snippets, migration 20260726010000).
 */
async function search(query: string, limit: number, agentId: string | null) {
  const supabase = createServiceClient()
  const { data, error } = await supabase.rpc('search_conversations', {
    search_query: query,
    match_limit: limit,
    filter_agent_id: agentId,
  })
  if (error) return { error: error.message }
  interface SearchConversationsRow {
    id: string
    run_id: string
    agent_id: string | null
    source: string
    status: string
    created_at: string
    rank: number
    prompt_snippet: string | null
    response_snippet: string | null
  }
  const rows = (data ?? []) as SearchConversationsRow[]
  const hits: RecallHit[] = rows.map((row) => ({
    id: row.id,
    runId: row.run_id,
    agentId: row.agent_id,
    source: row.source,
    status: row.status,
    createdAt: row.created_at,
    rank: row.rank,
    promptSnippet: row.prompt_snippet ?? '',
    responseSnippet: row.response_snippet ?? '',
  }))
  return { hits }
}

export async function GET(request: NextRequest) {
  const access = await requireDeckAccess(request)
  if (!access.ok) return access.error

  const params = request.nextUrl.searchParams
  const q = (params.get('q') ?? '').trim()
  if (!q) return NextResponse.json({ hits: [] })
  const limit = Math.min(Number(params.get('limit') ?? 15) || 15, MAX_LIMIT)
  const agentId = params.get('agent')

  const result = await search(q, limit, agentId)
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 500 })
  return NextResponse.json({ hits: result.hits })
}

const postSchema = z.object({
  query: z.string().trim().min(1),
  limit: z.number().int().min(1).max(MAX_LIMIT).optional(),
  agentId: z.string().uuid().optional(),
})

// POST is the daemon tool's shape (mcFetch defaults to POST) — same search,
// body instead of query string. Both GET and POST accept either auth mode.
export async function POST(request: NextRequest) {
  const access = await requireDeckAccess(request)
  if (!access.ok) return access.error

  const parsed = postSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join('; ') }, { status: 400 })
  }
  const result = await search(parsed.data.query, parsed.data.limit ?? 15, parsed.data.agentId ?? null)
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 500 })
  return NextResponse.json({ hits: result.hits })
}
