import { getUserRole } from '@/lib/auth-utils'
import { allowedAgentIds, loadFleetAccessInfo } from '@/lib/agent-access'
import type { RuntimeActor } from './schema'

type ServiceDb = { from: (table: string) => any }

/**
 * Resolves authorization from live app state, never from the daemon's cached
 * definition. A direct grant or an active equipped Skill can authorize an
 * active Action; static `tools: null` deliberately cannot.
 */
export async function authorizeCustomActionInvocation(supabase: ServiceDb, actionId: string, agentId: string, actor: RuntimeActor['actor']): Promise<string | null> {
  const { data: agent } = await supabase.from('agent_fleet_config')
    .select('id, is_active, custom_action_ids, skills')
    .eq('id', agentId).maybeSingle()
  if (!agent?.is_active) return 'agent_inactive'
  if (actor.kind === 'user') {
    const role = await getUserRole(actor.userId)
    if (!role) return 'actor_not_allowed'
    const permitted = allowedAgentIds(role, await loadFleetAccessInfo())
    if (permitted !== 'all' && !permitted.includes(agentId)) return 'actor_not_allowed'
  }
  const direct = ((agent.custom_action_ids as string[] | null) ?? []).includes(actionId)
  const skillIds = (agent.skills as string[] | null) ?? []
  const { data: skills } = skillIds.length > 0
    ? await supabase.from('daemon_skills').select('tools, is_active').in('id', skillIds)
    : { data: [] as Record<string, unknown>[] }
  return direct || (skills ?? []).some((skill: Record<string, unknown>) => skill.is_active && ((skill.tools as string[] | null) ?? []).includes(actionId))
    ? null : 'action_not_granted'
}
