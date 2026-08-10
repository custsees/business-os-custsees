import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { getSafeAction, getStoredAction } from '@/lib/custom-actions/repository'

const revokeSchema = z.object({ expectedDefinitionVersion: z.number().int().positive() })

/**
 * Revocation is intentionally app-first: clearing the encrypted Connection
 * makes runtime execution fail closed even if pausing the generated cron or
 * reloading the daemon is temporarily unavailable.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isOwnerOrAdmin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const parsed = revokeSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'invalid_revoke_request' }, { status: 400 })

  const { id } = await params
  const supabase = createServiceClient()
  const action = await getStoredAction(supabase, id)
  if (!action) return NextResponse.json({ error: 'action_not_found' }, { status: 404 })
  if (action.definition_version !== parsed.data.expectedDefinitionVersion) {
    return NextResponse.json({ error: 'definition_conflict' }, { status: 409 })
  }

  const { error } = await supabase.from('daemon_custom_actions').update({
    is_active: false,
    endpoint_ciphertext: null,
    endpoint_iv: null,
    endpoint_tag: null,
    endpoint_host: null,
    connection_revoked_at: new Date().toISOString(),
    definition_version: action.definition_version + 1,
  }).eq('id', id)
  if (error) return NextResponse.json({ error: 'action_revoke_failed' }, { status: 400 })

  // The scheduler owns its operational state. A failed pause does not undo the
  // revoked Action: the app execute boundary has already denied all effects.
  const pause = action.generated_cron_id
    ? await forwardToDaemon(`/schedule/${encodeURIComponent(action.generated_cron_id)}/pause`, { method: 'POST' }).catch(() => null)
    : null
  const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
  const safeAction = await getSafeAction(supabase, id)
  return NextResponse.json({
    ok: true,
    action: safeAction,
    reloadPending: !reload?.ok,
    cronPausePending: Boolean(action.generated_cron_id && !pause?.ok),
    stages: {
      database: 'complete',
      cronPause: !action.generated_cron_id ? 'not_requested' : pause?.ok ? 'complete' : 'pending',
      reload: reload?.ok ? 'complete' : 'pending',
    },
  }, { status: reload?.ok && (!action.generated_cron_id || pause?.ok) ? 200 : 207 })
}
