import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { createClient } from '@/lib/supabase/server'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { actionDefinitionSchema } from '@/lib/custom-actions/schema'
import { encryptConnectionSecret, isEncryptionKeyReady } from '@/lib/custom-actions/crypto'
import { isSafePublicUrl } from '@/lib/custom-actions/network'
import { validateTemplate } from '@/lib/custom-actions/template'
import { listSafeActions, toSafeActionDetail, type StoredCustomAction } from '@/lib/custom-actions/repository'
import { nextAvailableActionId } from '@/lib/custom-actions/ids'
import { getCustomActionRecipe } from '@/features/custom-actions/lib/recipes'

const createSchema = actionDefinitionSchema.extend({
  connectionUrl: z.string().url().optional(),
  requestTemplate: z.unknown().nullable().optional(),
  queryTemplate: z.record(z.string(), z.unknown()).default({}),
  originJobId: z.string().max(120).optional(),
})

function failure(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : 'invalid_action_definition'
  const known = new Set(['credential_unavailable', 'unsafe_destination', 'invalid_connection', 'recognized_connection_secret', 'reserved_id_collision'])
  return NextResponse.json({ error: known.has(message) ? message : 'invalid_action_definition' }, { status: message === 'credential_unavailable' ? 503 : status })
}

async function daemonReachable() {
  const response = await forwardToDaemon('/agents/config', { method: 'GET' }).catch(() => null)
  return Boolean(response?.ok)
}

export async function GET() {
  if (!(await isOwnerOrAdmin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  try {
    const supabase = createServiceClient()
    const actions = await listSafeActions(supabase)
    return NextResponse.json({ actions, credentialReady: isEncryptionKeyReady(process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY), daemonReachable: await daemonReachable() })
  } catch {
    return NextResponse.json({ error: 'action_list_failed' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  if (!(await isOwnerOrAdmin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const body = await request.json().catch(() => null)
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) return failure(new Error(parsed.error.issues.some((issue) => issue.message === 'recognized_connection_secret') ? 'recognized_connection_secret' : 'invalid_action_definition'))
  const recipe = getCustomActionRecipe(parsed.data.provider)
  if (!recipe || recipe.method !== parsed.data.method) return failure(new Error('invalid_action_definition'))
  if (recipe.id !== 'generic' && JSON.stringify(parsed.data.requestTemplate ?? null) !== JSON.stringify(recipe.requestTemplate)) return failure(new Error('invalid_action_definition'))
  if (parsed.data.connectionUrl && (!isSafePublicUrl(parsed.data.connectionUrl) || !recipe.validateEndpoint(parsed.data.connectionUrl))) return failure(new Error('invalid_connection'))
  const tokens = new Set(parsed.data.inputParams.map((input) => input.name))
  if (validateTemplate(parsed.data.requestTemplate ?? null, tokens).length || validateTemplate(parsed.data.queryTemplate, tokens).length) return failure(new Error('invalid_action_definition'))
  if (parsed.data.connectionUrl && !isEncryptionKeyReady(process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY)) return failure(new Error('credential_unavailable'))

  try {
    const supabase = createServiceClient()
    const { data: existing } = await supabase.from('daemon_custom_actions').select('id')
    const id = nextAvailableActionId(parsed.data.name, new Set((existing ?? []).map((row) => row.id as string)))
    const endpoint = parsed.data.connectionUrl ? encryptConnectionSecret(parsed.data.connectionUrl, process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY) : null
    const browser = await createClient()
    const { data: { user } } = await browser.auth.getUser()
    const host = parsed.data.connectionUrl ? new URL(parsed.data.connectionUrl).hostname.toLowerCase() : null
    const { data, error } = await supabase.from('daemon_custom_actions').insert({
      id,
      name: parsed.data.name,
      description: parsed.data.description,
      provider: parsed.data.provider,
      method: parsed.data.method,
      endpoint_ciphertext: endpoint?.ciphertext ?? null,
      endpoint_iv: endpoint?.iv ?? null,
      endpoint_tag: endpoint?.tag ?? null,
      secret_key_version: endpoint?.keyVersion ?? 1,
      endpoint_host: host,
      request_template: parsed.data.requestTemplate ?? null,
      query_template: parsed.data.queryTemplate,
      input_params: parsed.data.inputParams,
      origin_job_id: parsed.data.originJobId ?? null,
      created_by: user?.id ?? null,
    }).select().single()
    if (error || !data) return NextResponse.json({ error: 'invalid_action_definition' }, { status: 400 })
    const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
    return NextResponse.json({ action: toSafeActionDetail(data as StoredCustomAction), reloadPending: !reload?.ok }, { status: 201 })
  } catch (error) {
    return failure(error)
  }
}
