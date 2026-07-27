// Segundo Cerebro — write path (family-finance epic, PRP 04).
//
// The Neuronas room used to be strictly read-only: a folder the human curated
// by hand. This endpoint lets an agent add to it, which is a real change in
// what that room is — so agent-written memories are stamped as such
// (`metadata.source: agent`) and never disguised as the owner's own notes.
//
// Deliberately GENERIC, not finance-named: any agent or module can store a
// memory, and naming it after its first caller would guarantee a second,
// near-identical endpoint later.
//
// It lives app-side because that is where MEMORY_ROOT is reachable: on a VPS
// the daemon is a different container (DEPLOY.md), so a daemon-side writer
// would be writing into the wrong filesystem. Same reasoning as the AGENTS.md
// divergence note — memory lives app-side.
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { hasRole } from '@/lib/auth-utils'
import { writeMemory, MEMORY_TYPES, type MemoryType } from '@/features/cerebro/server/memory-write'

export const dynamic = 'force-dynamic'

async function authorized(request: Request): Promise<boolean> {
  const expected = process.env.OPENCLAW_GATEWAY_TOKEN
  const header = request.headers.get('authorization')
  if (expected && header?.replace('Bearer ', '') === expected) return true
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  return hasRole(user.id, 'owner', 'admin')
}

export async function POST(request: Request) {
  if (!(await authorized(request))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  let body: {
    name?: string
    description?: string
    type?: string
    content?: string
    links?: unknown
    written_by?: string
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const type = (body.type ?? 'reference') as MemoryType
  if (!(MEMORY_TYPES as readonly string[]).includes(type)) {
    return NextResponse.json(
      { error: `Invalid type "${body.type}". Valid: ${MEMORY_TYPES.join(', ')}.` },
      { status: 400 },
    )
  }

  const result = await writeMemory({
    name: (body.name ?? '').trim(),
    description: body.description ?? '',
    type,
    content: body.content ?? '',
    links: Array.isArray(body.links) ? body.links.filter((l): l is string => typeof l === 'string') : [],
    writtenBy: body.written_by,
  })

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return NextResponse.json({
    ok: true,
    name: body.name,
    created: result.created,
    // The path is echoed so the caller can say WHERE it stored the note; it is
    // a server-local path, not a URL, and reveals nothing a signed URL would.
    path: result.path,
  })
}
