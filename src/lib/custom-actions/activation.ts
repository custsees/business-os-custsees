import { isActivationReady } from './state'
import { getStoredAction } from './repository'

type ServiceDb = { from: (table: string) => any; rpc: (fn: string, args: Record<string, unknown>) => any }

export interface DirectActivationRequest {
  definitionVersion: number
  directAgentIds: string[]
  memberExposureAcknowledged: boolean
}

export interface GeneratedActionSkillPlan {
  id: string
  name: string
  description?: string
  category?: string
  prompt: string
  staticToolIds: string[]
  equipAgentIds: string[]
}

export interface ActionActivationBundleRequest extends DirectActivationRequest {
  idempotencyKey: string
  generatedSkill?: GeneratedActionSkillPlan
  originJobId?: string
  originCatalog?: 'business' | 'family'
}

/**
 * Calls the restricted DB transaction for direct or job-originated activation.
 * The transaction owns grants, optional generated Skill, and job evidence;
 * the daemon-owned schedule is deliberately prepared outside this boundary.
 */
export async function activateActionBundle(supabase: ServiceDb, actionId: string, request: ActionActivationBundleRequest) {
  const { data, error } = await supabase.rpc('activate_daemon_custom_action_bundle', {
    p_action_id: actionId,
    p_definition_version: request.definitionVersion,
    p_direct_agent_ids: request.directAgentIds,
    p_member_exposure_acknowledged: request.memberExposureAcknowledged,
    p_generated_skill: request.generatedSkill ?? null,
    p_origin_job_id: request.originJobId ?? null,
    p_origin_catalog: request.originCatalog ?? null,
    p_idempotency_key: request.idempotencyKey,
  })
  if (error) {
    const known = /action_not_found|connection_revoked|definition_conflict|current_test_required|no_effective_grant|agent_not_found|member_exposure_ack_required|invalid_generated_skill|generated_skill_conflict|activation_idempotency_conflict/.exec(error.message)?.[0]
    throw new Error(known ?? 'activation_failed')
  }
  return data as { actionId: string; active: boolean; skillId: string | null; agentIds: string[]; jobEvidenceLinked: boolean }
}

export async function activateDirectAction(supabase: ServiceDb, actionId: string, request: DirectActivationRequest) {
  const action = await getStoredAction(supabase as any, actionId)
  if (!action) throw new Error('action_not_found')
  if (!isActivationReady({ endpointConfigured: Boolean(action.endpoint_ciphertext), isActive: action.is_active, revokedAt: action.connection_revoked_at, definitionVersion: action.definition_version, lastTestedVersion: action.last_tested_version, lastTestOk: action.last_test_ok })) {
    throw new Error(action.connection_revoked_at ? 'connection_revoked' : 'current_test_required')
  }
  if (action.definition_version !== request.definitionVersion) throw new Error('definition_conflict')
  if (!request.directAgentIds.length) throw new Error('no_effective_grant')
  const { data: agents } = await supabase.from('agent_fleet_config').select('id, is_active').in('id', request.directAgentIds)
  if ((agents ?? []).length !== new Set(request.directAgentIds).size || (agents ?? []).some((agent: Record<string, unknown>) => !agent.is_active)) throw new Error('agent_not_found')
  const { data, error } = await supabase.rpc('activate_daemon_custom_action', {
    p_action_id: actionId,
    p_definition_version: request.definitionVersion,
    p_direct_agent_ids: request.directAgentIds,
    p_member_exposure_acknowledged: request.memberExposureAcknowledged,
  })
  if (error) {
    const known = /action_not_found|connection_revoked|definition_conflict|current_test_required|no_effective_grant|member_exposure_ack_required/.exec(error.message)?.[0]
    throw new Error(known ?? 'activation_failed')
  }
  return data
}
