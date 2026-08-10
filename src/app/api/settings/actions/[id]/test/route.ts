import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { executeSetupTest } from '@/lib/custom-actions/execute'
import { getSafeAction } from '@/lib/custom-actions/repository'

const testSchema = z.object({ definitionVersion: z.number().int().positive(), sampleArgs: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])), confirmedRealEffect: z.literal(true), invocationId: z.string().uuid() })

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isOwnerOrAdmin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const parsed = testSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'real_effect_not_confirmed' }, { status: 400 })
  const { id } = await params
  const supabase = createServiceClient()
  const result = await executeSetupTest(supabase, { actionId: id, ...parsed.data })
  const action = await getSafeAction(supabase, id)
  const status = result.error === 'action_not_found' ? 404 : result.error === 'definition_conflict' || result.error === 'duplicate_suppressed' ? 409 : result.error === 'credential_unavailable' ? 503 : result.error === 'action_timeout' ? 504 : 200
  return NextResponse.json({ ok: result.ok, action, result }, { status })
}
