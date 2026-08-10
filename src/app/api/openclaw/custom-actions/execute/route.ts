import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createServiceClient } from '@/lib/supabase/service'
import { executeCustomAction } from '@/lib/custom-actions/execute'
import { runtimeActorSchema } from '@/lib/custom-actions/schema'

const executionSchema = z.object({
  actionId: z.string().regex(/^[a-z][a-z0-9_]{0,59}$/),
  args: z.record(z.string(), z.union([z.string(), z.number().finite(), z.boolean()])),
  agentId: z.string().min(1),
  invocationId: z.string().uuid(),
  source: z.enum(['agent', 'cron']),
  actor: runtimeActorSchema.shape.actor,
}).superRefine((value, context) => {
  if (!runtimeActorSchema.safeParse({ source: value.source, actor: value.actor }).success) context.addIssue({ code: 'custom', message: 'invalid_actor' })
})

export async function POST(request: Request) {
  const expected = process.env.OPENCLAW_GATEWAY_TOKEN
  if (!expected || request.headers.get('authorization')?.replace('Bearer ', '') !== expected) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const parsed = executionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'invalid_actor' }, { status: 400 })
  const result = await executeCustomAction(createServiceClient(), parsed.data)
  const status = result.ok ? 200
    : result.error === 'action_not_found' ? 404
      : new Set(['action_not_granted', 'agent_inactive', 'actor_not_allowed']).has(result.error ?? '') ? 403
        : new Set(['action_inactive', 'connection_revoked', 'duplicate_suppressed']).has(result.error ?? '') ? 409
          : result.error === 'action_rate_limited' ? 429
            : result.error === 'credential_unavailable' || result.error === 'connection_unavailable' ? 503
              : result.error === 'action_timeout' || result.error === 'ambiguous_delivery' ? 504 : 400
  return NextResponse.json(result, { status })
}
