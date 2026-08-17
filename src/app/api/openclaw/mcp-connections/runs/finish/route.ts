import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createServiceClient } from '@/lib/supabase/service'
import { finalizeMcpConnectionRun } from '@/lib/mcp-connections/runs'

export const runtime = 'nodejs'

const bodySchema = z.object({
  invocationId: z.string().min(1),
  status: z.enum(['ok', 'error', 'unknown']),
  ok: z.boolean().nullable(),
  durationMs: z.number().int().min(0).optional(),
  errorCode: z.string().max(120).optional(),
}).refine((value) => (value.status === 'unknown') === (value.ok === null), { message: 'ok_status_mismatch' })

function authorized(request: NextRequest): boolean {
  const expected = process.env.OPENCLAW_GATEWAY_TOKEN
  return Boolean(expected && request.headers.get('authorization')?.replace('Bearer ', '') === expected)
}

// POST /api/openclaw/mcp-connections/runs/finish — finalizes the row
// runs/start claimed. A missing invocationId (the pending row was never
// written — e.g. the app was unreachable at start time and the daemon fell
// back to allowing the call anyway) is a no-op, not an error: there is
// nothing to finalize.
export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  }

  try {
    await finalizeMcpConnectionRun(createServiceClient(), parsed.data)
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'run_log_unavailable' }, { status: 502 })
  }
}
