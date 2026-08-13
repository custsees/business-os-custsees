import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { getSafeAction, getStoredAction, toSafeActionDetail } from '@/lib/custom-actions/repository'
import { publicMetadataStringSchema } from '@/lib/custom-actions/schema'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { getCustomActionDependencies, hardDeleteBlockers } from '@/lib/custom-actions/dependencies'
import { actionDefinitionSchema } from '@/lib/custom-actions/schema'
import { encryptConnectionSecret, isEncryptionKeyReady } from '@/lib/custom-actions/crypto'
import { isSafePublicUrl } from '@/lib/custom-actions/network'
import { validateTemplate } from '@/lib/custom-actions/template'
import { getCustomActionRecipe } from '@/features/custom-actions/lib/recipes'

const displayPatchSchema = z.object({
  expectedDefinitionVersion: z.number().int().positive(),
  name: publicMetadataStringSchema.max(120).optional(),
  description: publicMetadataStringSchema.optional(),
}).refine((value) => value.name !== undefined || value.description !== undefined, { message: 'no_updates' })

const executionPatchSchema = z.object({
  expectedDefinitionVersion: z.number().int().positive(),
  name: publicMetadataStringSchema.max(120).optional(),
  description: publicMetadataStringSchema.optional(),
  provider: publicMetadataStringSchema.max(60).optional(),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH']).optional(),
  replaceConnectionUrl: z.string().url().optional(),
  requestTemplate: z.unknown().nullable().optional(),
  queryTemplate: z.record(z.string(), z.unknown()).optional(),
  inputParams: z.array(z.unknown()).max(20).optional(),
}).refine((value) => value.name !== undefined || value.description !== undefined || value.provider !== undefined || value.method !== undefined || value.replaceConnectionUrl !== undefined || value.requestTemplate !== undefined || value.queryTemplate !== undefined || value.inputParams !== undefined, { message: 'no_updates' })

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isOwnerOrAdmin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { id } = await params
  try {
    const action = await getSafeAction(createServiceClient(), id)
    return action ? NextResponse.json({ action }) : NextResponse.json({ error: 'action_not_found' }, { status: 404 })
  } catch {
    return NextResponse.json({ error: 'action_read_failed' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isOwnerOrAdmin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const body = await request.json().catch(() => null)
  const parsed = executionPatchSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.some((issue) => issue.message === 'recognized_connection_secret') ? 'recognized_connection_secret' : 'invalid_action_definition' }, { status: 400 })
  const { id } = await params
  const supabase = createServiceClient()
  const current = await getStoredAction(supabase, id)
  if (!current) return NextResponse.json({ error: 'action_not_found' }, { status: 404 })
  if (current.definition_version !== parsed.data.expectedDefinitionVersion) return NextResponse.json({ error: 'definition_conflict' }, { status: 409 })
  const executionChanged = parsed.data.provider !== undefined || parsed.data.method !== undefined || parsed.data.replaceConnectionUrl !== undefined || parsed.data.requestTemplate !== undefined || parsed.data.queryTemplate !== undefined || parsed.data.inputParams !== undefined
  const updates: Record<string, unknown> = {}
  if (parsed.data.name !== undefined) updates.name = parsed.data.name
  if (parsed.data.description !== undefined) updates.description = parsed.data.description
  if (executionChanged) {
    const candidate = {
      id,
      name: parsed.data.name ?? current.name,
      description: parsed.data.description ?? current.description,
      provider: parsed.data.provider ?? current.provider,
      method: parsed.data.method ?? current.method,
      inputParams: parsed.data.inputParams ?? current.input_params,
    }
    const definition = actionDefinitionSchema.safeParse(candidate)
    if (!definition.success) return NextResponse.json({ error: definition.error.issues.some((issue) => issue.message === 'recognized_connection_secret') ? 'recognized_connection_secret' : 'invalid_action_definition' }, { status: 400 })
    const recipe = getCustomActionRecipe(definition.data.provider)
    if (!recipe || recipe.method !== definition.data.method) return NextResponse.json({ error: 'invalid_action_definition' }, { status: 400 })
    const requestTemplate = parsed.data.requestTemplate !== undefined ? parsed.data.requestTemplate : current.request_template
    const queryTemplate = parsed.data.queryTemplate !== undefined ? parsed.data.queryTemplate : current.query_template
    if (recipe.id !== 'generic' && JSON.stringify(requestTemplate) !== JSON.stringify(recipe.requestTemplate)) return NextResponse.json({ error: 'invalid_action_definition' }, { status: 400 })
    const tokens = new Set(definition.data.inputParams.map((input) => input.name))
    if (validateTemplate(requestTemplate, tokens).length || validateTemplate(queryTemplate, tokens).length) return NextResponse.json({ error: 'invalid_action_definition' }, { status: 400 })
    updates.provider = definition.data.provider
    updates.method = definition.data.method
    updates.input_params = definition.data.inputParams
    updates.request_template = requestTemplate
    updates.query_template = queryTemplate
    updates.definition_version = current.definition_version + 1
    updates.is_active = false
    updates.last_tested_version = null
    updates.last_tested_at = null
    updates.last_test_ok = null
    updates.last_test_message = null
    if (parsed.data.replaceConnectionUrl !== undefined) {
      if (!isEncryptionKeyReady(process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY)) return NextResponse.json({ error: 'credential_unavailable' }, { status: 503 })
      if (!isSafePublicUrl(parsed.data.replaceConnectionUrl) || !recipe.validateEndpoint(parsed.data.replaceConnectionUrl)) return NextResponse.json({ error: 'invalid_connection' }, { status: 400 })
      const envelope = encryptConnectionSecret(parsed.data.replaceConnectionUrl, process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY)
      updates.endpoint_ciphertext = envelope.ciphertext
      updates.endpoint_iv = envelope.iv
      updates.endpoint_tag = envelope.tag
      updates.secret_key_version = envelope.keyVersion
      updates.endpoint_host = new URL(parsed.data.replaceConnectionUrl).hostname.toLowerCase()
      updates.connection_revoked_at = null
    }
  }
  const { data, error } = await supabase.from('daemon_custom_actions').update(updates).eq('id', id).select().single()
  if (error || !data) return NextResponse.json({ error: 'action_update_failed' }, { status: 400 })
  const pause = executionChanged && current.generated_cron_id
    ? await forwardToDaemon(`/schedule/${encodeURIComponent(current.generated_cron_id)}/pause`, { method: 'POST' }).catch(() => null)
    : null
  const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
  return NextResponse.json({ action: toSafeActionDetail(data as any), testInvalidated: executionChanged, reloadPending: !reload?.ok, cronPausePending: Boolean(executionChanged && current.generated_cron_id && !pause?.ok) }, { status: reload?.ok && (!executionChanged || !current.generated_cron_id || pause?.ok) ? 200 : 207 })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isOwnerOrAdmin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { id } = await params
  const supabase = createServiceClient()
  const action = await getStoredAction(supabase, id)
  if (!action) return NextResponse.json({ error: 'action_not_found' }, { status: 404 })
  if (new URL(request.url).searchParams.get('hard') === 'true') {
    const dependencies = await getCustomActionDependencies(supabase, id)
    const blockers = dependencies ? hardDeleteBlockers(dependencies) : ['action_not_found']
    if (action.activated_at || action.is_active) blockers.unshift('activation_history')
    if (blockers.length > 0) return NextResponse.json({ error: 'hard_delete_blocked', blockers }, { status: 409 })
    const { error } = await supabase.from('daemon_custom_actions').delete().eq('id', id)
    if (error) return NextResponse.json({ error: 'action_delete_failed' }, { status: 400 })
    const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
    return NextResponse.json({ ok: true, reloadPending: !reload?.ok }, { status: reload?.ok ? 200 : 207 })
  }
  const { data, error } = await supabase.from('daemon_custom_actions').update({ is_active: false }).eq('id', id).select().single()
  if (error || !data) return NextResponse.json({ error: 'action_update_failed' }, { status: 400 })
  const pause = action.generated_cron_id
    ? await forwardToDaemon(`/schedule/${encodeURIComponent(action.generated_cron_id)}/pause`, { method: 'POST' }).catch(() => null)
    : null
  const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
  return NextResponse.json({
    ok: true,
    action: toSafeActionDetail(data as any),
    reloadPending: !reload?.ok,
    cronPausePending: Boolean(action.generated_cron_id && !pause?.ok),
  }, { status: reload?.ok && (!action.generated_cron_id || pause?.ok) ? 200 : 207 })
}
