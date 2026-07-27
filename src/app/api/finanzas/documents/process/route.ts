import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { getModuleState } from '@/lib/modules'
import { forwardToDaemon } from '@/lib/daemon-proxy'

// POST /api/finanzas/documents/process — re-fire the ingest run (PRP 06).
//
// This is the RETRY path, not the main one: uploading already auto-starts
// ingestion (PRP 03). It exists for the stuck cases — a document that sat in
// `queued` because the daemon was down, or a `processing` row abandoned by a
// restart — so the user has an affordance right where they're watching instead
// of being sent to chat to ask for it.
//
// Session-authenticated (this one is for the human in the browser, not the
// daemon), and it reuses the same `POST /schedule/finance-ingest/run` the
// upload trigger fires, so there stays exactly one definition of "process
// pending documents".
export async function POST() {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { enabled } = await getModuleState('finances')
  if (!enabled) {
    return NextResponse.json({ error: 'The finances module is disabled for this installation' }, { status: 404 })
  }

  const res = await forwardToDaemon('/schedule/finance-ingest/run', { method: 'POST' })
  if (!res.ok) {
    // A daemon that's down, or an installation whose crons.json has no
    // finance-ingest job. Say which rather than a bare failure: the fixes are
    // completely different.
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
    return NextResponse.json(
      {
        error: body?.offline
          ? 'The agent daemon is unreachable, so nothing can process right now. The document stays queued and will be picked up when it is back.'
          : 'The daemon has no `finance-ingest` job configured. Add it to crons.json (see daemon/crons.example.json).',
        offline: !!body?.offline,
      },
      { status: 503 },
    )
  }
  return NextResponse.json({ ok: true })
}
