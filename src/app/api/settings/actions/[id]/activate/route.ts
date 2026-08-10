import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { activateActionBundle } from '@/lib/custom-actions/activation'
import { getSafeAction } from '@/lib/custom-actions/repository'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { isValidCronExpression } from '@/features/cron/lib/schedule-builder'
import { prepareActionSchedule, enablePreparedActionSchedule } from '@/lib/custom-actions/cron-coordinator'
import { publicMetadataStringSchema } from '@/lib/custom-actions/schema'
import { unknownFleetToolIds } from '@/lib/agent-fleet-validation'

const scheduleSchema = z.object({
  label: publicMetadataStringSchema.max(120),
  schedule: z.string().trim().refine(isValidCronExpression, 'invalid_schedule'),
  prompt: publicMetadataStringSchema.max(1000),
  agentId: z.string().min(1),
  mode: z.enum(['business', 'family']).optional(),
  category: publicMetadataStringSchema.max(120).optional(),
  telegram: z.boolean().optional(),
  enable: z.boolean().default(false),
})
const generatedSkillSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,59}$/),
  name: publicMetadataStringSchema.max(120),
  description: publicMetadataStringSchema.max(1000).optional(),
  category: publicMetadataStringSchema.max(120).optional(),
  prompt: z.string().max(20_000).refine((value) => !/https:\/\/(?:hooks\.slack\.com\/services\/|(?:discord(?:app)?\.com)\/api\/webhooks\/|hooks\.zapier\.com\/hooks\/catch\/|hook\.(?:us\d+\.)?make\.com\/)/i.test(value), 'recognized_connection_secret'),
  staticToolIds: z.array(z.string()).max(100).default([]),
  equipAgentIds: z.array(z.string()).min(1),
}).strict()
const activationSchema = z.object({
  definitionVersion: z.number().int().positive(),
  idempotencyKey: z.string().uuid(),
  directAgentIds: z.array(z.string()).default([]),
  memberExposureAcknowledged: z.boolean().default(false),
  generatedSkill: generatedSkillSchema.optional(),
  schedule: scheduleSchema.optional(),
  originJobId: z.string().min(1).max(120).optional(),
  originCatalog: z.enum(['business', 'family']).optional(),
}).superRefine((value, context) => {
  if (value.directAgentIds.length === 0 && (value.generatedSkill?.equipAgentIds.length ?? 0) === 0) {
    context.addIssue({ code: 'custom', message: 'no_effective_grant' })
  }
})

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isOwnerOrAdmin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const parsed = activationSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'invalid_activation_plan' }, { status: 400 })
  const { id } = await params
  try {
    const supabase = createServiceClient()
    if (parsed.data.generatedSkill) {
      const unknown = await unknownFleetToolIds(parsed.data.generatedSkill.staticToolIds)
      if (unknown.length > 0) return NextResponse.json({ error: 'invalid_generated_skill' }, { status: 400 })
    }
    const prepared = await prepareActionSchedule(id, parsed.data.schedule)
    if (prepared.status === 'failed') return NextResponse.json({ error: prepared.error, status: 'not_activated', stages: { validation: { status: 'completed' }, schedulePrepared: prepared } }, { status: 503 })
    const databaseActivation = await activateActionBundle(supabase, id, parsed.data)
    if (prepared.id || parsed.data.originJobId) {
      await supabase.from('daemon_custom_actions').update({
        ...(prepared.id ? { generated_cron_id: prepared.id } : {}),
        ...(parsed.data.originJobId ? { origin_job_id: parsed.data.originJobId } : {}),
      }).eq('id', id)
    }
    const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
    let reloadVerified = false
    if (reload?.ok) {
      const config = await forwardToDaemon('/agents/config', { method: 'GET' }).catch(() => null)
      const payload = config ? await config.json().catch(() => null) as { agents?: Array<{ id: string; effectiveCustomActionIds?: string[] }> } | null : null
      reloadVerified = Boolean(config?.ok && payload?.agents && databaseActivation.agentIds.every((agentId) =>
        payload.agents?.some((agent) => agent.id === agentId && agent.effectiveCustomActionIds?.includes(id)),
      ))
    }
    const scheduleEnabled = parsed.data.schedule?.enable && reloadVerified
      ? await enablePreparedActionSchedule(id)
      : parsed.data.schedule ? { status: parsed.data.schedule.enable ? 'pending' as const : 'not_requested' as const, id: prepared.id } : { status: 'not_requested' as const }
    const action = await getSafeAction(supabase, id)
    const partial = !reloadVerified || scheduleEnabled.status === 'failed' || scheduleEnabled.status === 'pending'
    return NextResponse.json({
      ok: true,
      status: partial ? 'partially_activated' : 'active',
      action,
      reloadPending: !reloadVerified,
      stages: {
        validation: { status: 'completed' },
        schedulePrepared: prepared,
        databaseActivation: { status: 'completed', ...databaseActivation },
        runtimeReload: { status: reloadVerified ? 'completed' : 'pending' },
        scheduleEnabled,
      },
    }, { status: partial ? 207 : 200 })
  } catch (error) {
    const code = error instanceof Error ? error.message : 'activation_failed'
    const status = new Set(['action_not_found', 'agent_not_found']).has(code) ? 404 : new Set(['definition_conflict', 'current_test_required', 'connection_revoked', 'activation_idempotency_conflict', 'generated_skill_conflict']).has(code) ? 409 : 400
    return NextResponse.json({ error: code }, { status })
  }
}
