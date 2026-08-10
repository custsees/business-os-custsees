import { getStoredAction } from './repository'

type ServiceDb = { from: (table: string) => any }

export interface CustomActionDependencies {
  directAgentIds: string[]
  skillIds: string[]
  activeSkillIds: string[]
  generatedCronId: string | null
  autonomyJobIds: string[]
}

/**
 * One server-only dependency view for lifecycle decisions. It deliberately
 * reports references rather than removing them: disabled/revoked Actions must
 * remain visible as drift until an owner changes the dependent artifact.
 */
export async function getCustomActionDependencies(supabase: ServiceDb, actionId: string): Promise<CustomActionDependencies | null> {
  const action = await getStoredAction(supabase as any, actionId)
  if (!action) return null
  const [agentsResult, skillsResult, autonomyResult] = await Promise.all([
    supabase.from('agent_fleet_config').select('id, custom_action_ids'),
    supabase.from('daemon_skills').select('id, tools, is_active'),
    supabase.from('autonomy_job_state').select('job_id, linked_kind, linked_ref').eq('linked_kind', 'tool').eq('linked_ref', actionId),
  ])
  const skillReferences = (skillsResult.data ?? []).filter((skill: Record<string, unknown>) => ((skill.tools as string[] | null) ?? []).includes(actionId))
  return {
    directAgentIds: (agentsResult.data ?? []).filter((agent: Record<string, unknown>) => ((agent.custom_action_ids as string[] | null) ?? []).includes(actionId)).map((agent: Record<string, unknown>) => agent.id as string),
    skillIds: skillReferences.map((skill: Record<string, unknown>) => skill.id as string),
    activeSkillIds: skillReferences.filter((skill: Record<string, unknown>) => skill.is_active).map((skill: Record<string, unknown>) => skill.id as string),
    generatedCronId: action.generated_cron_id,
    autonomyJobIds: (autonomyResult.data ?? []).map((row: Record<string, unknown>) => row.job_id as string),
  }
}

export function hardDeleteBlockers(dependencies: CustomActionDependencies): string[] {
  const blockers: string[] = []
  if (dependencies.directAgentIds.length) blockers.push('agent_grants')
  if (dependencies.activeSkillIds.length) blockers.push('skill_grants')
  if (dependencies.generatedCronId) blockers.push('generated_cron')
  if (dependencies.autonomyJobIds.length) blockers.push('autonomy_evidence')
  return blockers
}
