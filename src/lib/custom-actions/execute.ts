import { decryptConnectionSecret } from './crypto'
import { getStoredAction, finalizeActionRun, type StoredCustomAction } from './repository'
import { renderTemplate } from './template'
import { safeOutboundFetch } from './safe-fetch'
import { runtimeActorSchema, type RuntimeActor } from './schema'
import type { CustomActionInputParam } from '@/features/custom-actions'
import { authorizeCustomActionInvocation } from './authorization'

type ServiceDb = { from: (table: string) => any }
type Primitive = string | number | boolean

export interface ActionExecutionInput {
  actionId: string
  args: Record<string, Primitive>
  agentId: string
  invocationId: string
  source: 'agent' | 'cron'
  actor: RuntimeActor['actor']
}

export interface ActionExecutionResult {
  ok: boolean
  status: 'ok' | 'error'
  httpStatus?: number
  durationMs: number
  result?: string
  error?: string
  retryable?: boolean
  untrustedExternalContent?: true
}

const NORMAL_LIMIT = 30
const TEST_LIMIT = 10
const RATE_WINDOW_MS = 5 * 60_000

export function validateActionArgs(inputParams: CustomActionInputParam[], args: Record<string, unknown>): Record<string, Primitive> {
  const known = new Map(inputParams.map((input) => [input.name, input]))
  for (const key of Object.keys(args)) if (!known.has(key)) throw new Error('invalid_args')
  const result: Record<string, Primitive> = {}
  for (const input of inputParams) {
    const value = args[input.name]
    if (value === undefined) {
      if (input.required) throw new Error('invalid_args')
      continue
    }
    const valid = (input.type === 'text' && typeof value === 'string')
      || (input.type === 'number' && typeof value === 'number' && Number.isFinite(value))
      || (input.type === 'boolean' && typeof value === 'boolean')
    if (!valid) throw new Error('invalid_args')
    result[input.name] = value as Primitive
  }
  return result
}

/** A transport response is only a completed Action when the provider accepted it. */
export function isSuccessfulActionHttpStatus(status: number): boolean {
  return status >= 200 && status < 300
}

function errorResult(error: unknown, durationMs: number): ActionExecutionResult {
  const code = error instanceof Error ? error.message : 'action_failed'
  const safe = new Set(['invalid_args', 'invalid_actor', 'action_not_found', 'action_inactive', 'connection_revoked', 'action_not_granted', 'agent_inactive', 'actor_not_allowed', 'action_rate_limited', 'credential_unavailable', 'unsafe_destination', 'action_timeout', 'ambiguous_delivery', 'response_too_large', 'too_many_redirects', 'connection_unavailable', 'duplicate_suppressed'])
  return { ok: false, status: 'error', durationMs, error: safe.has(code) ? code : 'action_failed', retryable: code === 'connection_unavailable' || code === 'action_timeout' }
}

async function claimInvocation(supabase: ServiceDb, input: ActionExecutionInput, actor: RuntimeActor['actor']): Promise<'claimed' | 'duplicate'> {
  const { error } = await supabase.from('daemon_custom_action_runs').insert({
    invocation_id: input.invocationId,
    action_id: input.actionId,
    source: input.source,
    agent_id: input.agentId,
    actor_kind: actor.kind,
    actor_user_id: actor.kind === 'user' ? actor.userId : null,
    actor_channel: actor.kind === 'channel' ? actor.channel : null,
    status: 'pending',
  })
  if (!error) return 'claimed'
  if (/unique|duplicate/i.test(error.message)) return 'duplicate'
  throw new Error('action_failed')
}

async function enforceRateLimit(supabase: ServiceDb, actionId: string, source: 'test' | 'agent' | 'cron'): Promise<void> {
  const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString()
  let query = supabase.from('daemon_custom_action_runs').select('id', { count: 'exact', head: true }).eq('action_id', actionId).gte('created_at', since)
  query = source === 'cron' || source === 'agent' ? query.in('source', ['agent', 'cron']) : query.eq('source', 'test')
  const { count, error } = await query
  if (error) throw new Error('action_failed')
  const limit = source === 'test' ? TEST_LIMIT : NORMAL_LIMIT
  if ((count ?? 0) >= limit) throw new Error('action_rate_limited')
}

export function prepareActionRequest(row: StoredCustomAction, args: Record<string, Primitive>, options: { allowInactive?: boolean } = {}): { endpoint: string; body: string | undefined; method: StoredCustomAction['method'] } {
  if (!options.allowInactive && !row.is_active) throw new Error('action_inactive')
  if (row.connection_revoked_at) throw new Error('connection_revoked')
  if (!row.endpoint_ciphertext || !row.endpoint_iv || !row.endpoint_tag) throw new Error('connection_unavailable')
  const endpoint = decryptConnectionSecret({ ciphertext: row.endpoint_ciphertext, iv: row.endpoint_iv, tag: row.endpoint_tag, keyVersion: row.secret_key_version }, process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY)
  const body = row.request_template === null || row.request_template === undefined ? undefined : JSON.stringify(renderTemplate(row.request_template, args))
  const query = row.query_template && typeof row.query_template === 'object' ? renderTemplate(row.query_template, args) : {}
  const url = new URL(endpoint)
  for (const [key, value] of Object.entries(query as Record<string, Primitive>)) url.searchParams.set(key, String(value))
  return { endpoint: url.toString(), body, method: row.method }
}

async function executeStoredAction(row: StoredCustomAction, args: Record<string, Primitive>, options?: { allowInactive?: boolean }): Promise<{ httpStatus: number; result: string }> {
  const request = prepareActionRequest(row, args, options)
  const response = await safeOutboundFetch(request.endpoint, request.body, { method: request.method })
  return { httpStatus: response.status, result: response.text.slice(0, 4096) }
}

/** App-owned final authorization and execution boundary for all daemon calls. */
export async function executeCustomAction(supabase: ServiceDb, input: ActionExecutionInput): Promise<ActionExecutionResult> {
  const started = Date.now()
  const parsedActor = runtimeActorSchema.safeParse({ source: input.source, actor: input.actor })
  if (!parsedActor.success) return errorResult(new Error('invalid_actor'), 0)
  let claimed = false
  try {
    const row = await getStoredAction(supabase as any, input.actionId)
    if (!row) throw new Error('action_not_found')
    const grantFailure = await authorizeCustomActionInvocation(supabase, input.actionId, input.agentId, input.actor)
    if (grantFailure) throw new Error(grantFailure)
    const args = validateActionArgs(row.input_params, input.args)
    await enforceRateLimit(supabase, input.actionId, input.source)
    if (await claimInvocation(supabase, input, input.actor) === 'duplicate') throw new Error('duplicate_suppressed')
    claimed = true
    const external = await executeStoredAction(row, args)
    const durationMs = Date.now() - started
    const ok = isSuccessfulActionHttpStatus(external.httpStatus)
    await finalizeActionRun(supabase as any, input.invocationId, { ok, httpStatus: external.httpStatus, durationMs, errorCode: ok ? undefined : 'provider_error' })
    await supabase.from('daemon_custom_actions').update({ last_used_at: new Date().toISOString(), last_use_ok: ok }).eq('id', input.actionId)
    if (!ok) {
      // A rejected provider response can contain arbitrary external text. The
      // Action caller and Deck receive only the stable error code/status.
      return { ok: false, status: 'error', httpStatus: external.httpStatus, durationMs, error: 'provider_error', retryable: external.httpStatus >= 500 }
    }
    return { ok: true, status: 'ok', httpStatus: external.httpStatus, durationMs, result: external.result, untrustedExternalContent: true }
  } catch (error) {
    const durationMs = Date.now() - started
    // Once an outbound run is claimed, a transport timeout cannot prove that
    // the destination did not receive it. Keep retries human-directed.
    const result = claimed && error instanceof Error && error.message === 'action_timeout'
      ? errorResult(new Error('ambiguous_delivery'), durationMs)
      : errorResult(error, durationMs)
    if (claimed) {
      await finalizeActionRun(supabase as any, input.invocationId, { ok: false, durationMs, errorCode: result.error })
      await supabase.from('daemon_custom_actions').update({ last_used_at: new Date().toISOString(), last_use_ok: false }).eq('id', input.actionId)
    }
    return result
  }
}

export async function executeSetupTest(supabase: ServiceDb, input: { actionId: string; invocationId: string; definitionVersion: number; sampleArgs: Record<string, Primitive> }) {
  const started = Date.now()
  let claimed = false
  try {
    const row = await getStoredAction(supabase as any, input.actionId)
    if (!row) throw new Error('action_not_found')
    if (row.definition_version !== input.definitionVersion) throw new Error('definition_conflict')
    const args = validateActionArgs(row.input_params, input.sampleArgs)
    await enforceRateLimit(supabase, input.actionId, 'test')
    const { error } = await supabase.from('daemon_custom_action_runs').insert({ invocation_id: input.invocationId, action_id: input.actionId, source: 'test', agent_id: null, actor_kind: 'setup_test', status: 'pending' })
    if (error) throw new Error(/unique|duplicate/i.test(error.message) ? 'duplicate_suppressed' : 'action_failed')
    claimed = true
    // Setup tests intentionally permit inactive Actions, but share the reviewed request construction.
    const external = await executeStoredAction(row, args, { allowInactive: true })
    const durationMs = Date.now() - started
    const ok = external.httpStatus >= 200 && external.httpStatus < 300
    await finalizeActionRun(supabase as any, input.invocationId, { ok, httpStatus: external.httpStatus, durationMs, errorCode: ok ? undefined : 'provider_error' })
    await supabase.from('daemon_custom_actions').update({ last_tested_version: row.definition_version, last_tested_at: new Date().toISOString(), last_test_ok: ok, last_test_message: ok ? 'Connection test completed.' : 'Connection test was not accepted by the provider.' }).eq('id', row.id)
    return { ok, status: ok ? 'ok' as const : 'error' as const, httpStatus: external.httpStatus, durationMs, result: ok ? 'Connection test completed.' : 'Connection test was not accepted by the provider.' }
  } catch (error) {
    const durationMs = Date.now() - started
    const result = errorResult(error, durationMs)
    if (claimed) await finalizeActionRun(supabase as any, input.invocationId, { ok: false, durationMs, errorCode: result.error })
    await supabase.from('daemon_custom_actions').update({ last_tested_at: new Date().toISOString(), last_test_ok: false, last_test_message: 'Connection test could not be completed.' }).eq('id', input.actionId)
    return result
  }
}
