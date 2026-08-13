import type { CustomActionInputParam, SafeCustomActionDetail } from '@/features/custom-actions'
import { deriveLifecycleState } from './state'
import { toPublicCustomAction } from './projection'

/** The only Action fields that may leave the server-side repository. */
const SAFE_ACTION_COLUMNS = 'id, name, description, provider, method, endpoint_host, connection_revoked_at, is_active, activated_at, definition_version, last_tested_version, last_tested_at, last_test_ok, last_test_message, last_used_at, last_use_ok, input_params, origin_job_id, generated_skill_id, generated_cron_id'
const SECRET_ACTION_COLUMNS = `${SAFE_ACTION_COLUMNS}, endpoint_ciphertext, endpoint_iv, endpoint_tag, secret_key_version, request_template, query_template`

export interface StoredCustomAction {
  id: string
  name: string
  description: string
  provider: string
  method: 'GET' | 'POST' | 'PUT' | 'PATCH'
  endpoint_ciphertext: string | null
  endpoint_iv: string | null
  endpoint_tag: string | null
  secret_key_version: number
  endpoint_host: string | null
  connection_revoked_at: string | null
  request_template: unknown
  query_template: unknown
  input_params: CustomActionInputParam[]
  is_active: boolean
  activated_at: string | null
  definition_version: number
  last_tested_version: number | null
  last_tested_at: string | null
  last_test_ok: boolean | null
  last_test_message: string | null
  last_used_at: string | null
  last_use_ok: boolean | null
  origin_job_id: string | null
  generated_skill_id: string | null
  generated_cron_id: string | null
}

type ServiceDb = { from: (table: string) => any; rpc: (fn: string, args: Record<string, unknown>) => any }

function rowToStored(row: Record<string, unknown>): StoredCustomAction {
  return row as unknown as StoredCustomAction
}

export function toSafeActionDetail(row: StoredCustomAction, directAgentIds: string[] = [], usedBySkills: string[] = []): SafeCustomActionDetail {
  return {
    ...toPublicCustomAction(row as StoredCustomAction & Record<string, unknown>),
    method: row.method,
    state: deriveLifecycleState({
      endpointConfigured: Boolean(row.endpoint_ciphertext && row.endpoint_iv && row.endpoint_tag),
      isActive: row.is_active,
      revokedAt: row.connection_revoked_at,
      definitionVersion: row.definition_version,
      lastTestedVersion: row.last_tested_version,
      lastTestOk: row.last_test_ok,
    }) as SafeCustomActionDetail['state'],
    endpointConfigured: Boolean(row.endpoint_ciphertext && row.endpoint_iv && row.endpoint_tag),
    endpointHost: row.endpoint_host,
    isActive: row.is_active,
    activatedAt: row.activated_at,
    definitionVersion: row.definition_version,
    lastTestedAt: row.last_tested_at,
    lastTestOk: row.last_test_ok,
    lastUsedAt: row.last_used_at,
    lastUseOk: row.last_use_ok,
    directAgentIds,
    usedBySkills,
    originJobId: row.origin_job_id,
    generatedSkillId: row.generated_skill_id,
    generatedCronId: row.generated_cron_id,
  }
}

export async function listSafeActions(supabase: ServiceDb): Promise<SafeCustomActionDetail[]> {
  const { data, error } = await supabase.from('daemon_custom_actions').select(SAFE_ACTION_COLUMNS).order('created_at', { ascending: true })
  if (error) throw new Error('action_list_failed')
  const rows = (data ?? []) as Record<string, unknown>[]
  const actionIds = new Set(rows.map((row) => row.id as string))
  const [agentResult, skillResult] = await Promise.all([
    supabase.from('agent_fleet_config').select('id, custom_action_ids'),
    supabase.from('daemon_skills').select('id, tools'),
  ])
  const direct = new Map<string, string[]>()
  for (const agent of agentResult.data ?? []) for (const id of (agent.custom_action_ids as string[] | null) ?? []) {
    if (actionIds.has(id)) direct.set(id, [...(direct.get(id) ?? []), agent.id as string])
  }
  const skills = new Map<string, string[]>()
  for (const skill of skillResult.data ?? []) for (const id of (skill.tools as string[] | null) ?? []) {
    if (actionIds.has(id)) skills.set(id, [...(skills.get(id) ?? []), skill.id as string])
  }
  return rows.map((row) => toSafeActionDetail(rowToStored(row), direct.get(row.id as string) ?? [], skills.get(row.id as string) ?? []))
}

export async function getStoredAction(supabase: ServiceDb, id: string): Promise<StoredCustomAction | null> {
  const { data, error } = await supabase.from('daemon_custom_actions').select(SECRET_ACTION_COLUMNS).eq('id', id).maybeSingle()
  if (error) throw new Error('action_read_failed')
  return data ? rowToStored(data as Record<string, unknown>) : null
}

export async function getSafeAction(supabase: ServiceDb, id: string): Promise<SafeCustomActionDetail | null> {
  const row = await getStoredAction(supabase, id)
  if (!row) return null
  const [agentResult, skillResult] = await Promise.all([
    supabase.from('agent_fleet_config').select('id, custom_action_ids'),
    supabase.from('daemon_skills').select('id, tools'),
  ])
  const direct = (agentResult.data ?? []).filter((agent: Record<string, unknown>) => ((agent.custom_action_ids as string[] | null) ?? []).includes(id)).map((agent: Record<string, unknown>) => agent.id as string)
  const skills = (skillResult.data ?? []).filter((skill: Record<string, unknown>) => ((skill.tools as string[] | null) ?? []).includes(id)).map((skill: Record<string, unknown>) => skill.id as string)
  return toSafeActionDetail(row, direct, skills)
}

export async function listActivePublicActions(supabase: ServiceDb) {
  const { data, error } = await supabase.from('daemon_custom_actions')
    .select('id, name, description, provider, input_params')
    .eq('is_active', true)
    .is('connection_revoked_at', null)
    .order('created_at', { ascending: true })
  if (error) throw new Error('config_read_failed')
  return ((data ?? []) as Record<string, unknown>[]).map((row) => toPublicCustomAction(row as any))
}

export async function finalizeActionRun(supabase: ServiceDb, invocationId: string, result: { ok: boolean; httpStatus?: number; durationMs: number; errorCode?: string }) {
  await supabase.from('daemon_custom_action_runs').update({
    status: result.ok ? 'ok' : 'error',
    ok: result.ok,
    http_status: result.httpStatus ?? null,
    duration_ms: result.durationMs,
    error_code: result.errorCode ?? null,
  }).eq('invocation_id', invocationId).eq('status', 'pending')
}
