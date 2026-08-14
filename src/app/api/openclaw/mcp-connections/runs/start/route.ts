import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createServiceClient } from '@/lib/supabase/service'
import { runtimeActorSchema } from '@/lib/custom-actions/schema'
import { startMcpConnectionRun } from '@/lib/mcp-connections/runs'

export const runtime = 'nodejs'

const toolPolicySchema = z.enum(['safe_read', 'sensitive_read', 'preview', 'commit', 'direct_effect'])

const bodySchema = z.object({
  invocationId: z.string().min(1),
  connectionId: z.string().min(1),
  provider: z.string().min(1),
  serverName: z.string().min(1),
  toolName: z.string().min(1),
  policy: toolPolicySchema,
  source: z.enum(['agent', 'cron']),
  actor: runtimeActorSchema.shape.actor,
  agentId: z.string().nullable(),
  chatSessionId: z.string().nullable(),
}).superRefine((value, context) => {
  if (!runtimeActorSchema.safeParse({ source: value.source, actor: value.actor }).success) {
    context.addIssue({ code: 'custom', message: 'invalid_actor', path: ['actor'] })
  }
})

function authorized(request: NextRequest): boolean {
  const expected = process.env.OPENCLAW_GATEWAY_TOKEN
  return Boolean(expected && request.headers.get('authorization')?.replace('Bearer ', '') === expected)
}

// POST /api/openclaw/mcp-connections/runs/start — the rate-limit gate
// makeCanUseTool calls synchronously, right before letting a granted remote
// tool call through (dapta-mcp-integration PRP 05: "the gate belongs beside
// makeCanUseTool() because that is the last host-owned point before
// execution"). Rate-limit check and row claim happen atomically from the
// caller's perspective — a denied call writes nothing and consumes no quota.
export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  }

  try {
    const result = await startMcpConnectionRun(createServiceClient(), parsed.data)
    if (!result.allowed) {
      return NextResponse.json({ allowed: false, limit: result.limit, retryAfterMs: result.retryAfterMs }, { status: 429 })
    }
    return NextResponse.json({ allowed: true })
  } catch {
    // A logging failure must never be the reason a real tool call gets
    // blocked — the daemon's own caller fails this open (see
    // remote-mcp-run-log.ts's header), but a 5xx here still tells it
    // definitively that the app-side write did not happen.
    return NextResponse.json({ error: 'run_log_unavailable' }, { status: 502 })
  }
}
