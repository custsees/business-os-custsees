import type { BlueprintMcpRequirement } from '../data/equipment/types'

/**
 * Pure state evaluation for the Blueprint drawer's Equipment section
 * (dapta-mcp-integration PRP 06) — the five honesty-rule states: Not
 * connected, Connected (needs configure), Configured (not granted),
 * Equipped, Needs policy review. Evaluated at the blueprint level (any
 * granted agent counts), distinct from AgentReviewScreen's own
 * agent-scoped "is THIS agent equipped" check.
 */
export type DaptaEquipmentState =
  | 'not_connected'
  | 'connected_needs_configure'
  | 'configured_not_granted'
  | 'equipped'
  | 'needs_policy_review'

export interface DaptaEquipmentEvaluation {
  state: DaptaEquipmentState
  missingRequiredPackIds: readonly string[]
  equippedAgentIds: readonly string[]
}

export interface DaptaConnectionSnapshot {
  /** True only when the connection positively is_active. */
  active: boolean
  /** Connected but never configured/activated — owner/admin-only signal (useDaptaConnection); undefined when unknown (a member session degrades to 'not_connected' rather than guessing). */
  connectedNotConfigured?: boolean
  reviewRequired?: boolean
  packIds: readonly string[]
  directAgentIds: readonly string[]
}

export function evaluateDaptaEquipment(
  requirement: Pick<BlueprintMcpRequirement, 'requiredPackIds'>,
  snapshot: DaptaConnectionSnapshot | null,
): DaptaEquipmentEvaluation {
  if (!snapshot || !snapshot.active) {
    return {
      state: snapshot?.connectedNotConfigured ? 'connected_needs_configure' : 'not_connected',
      missingRequiredPackIds: requirement.requiredPackIds,
      equippedAgentIds: [],
    }
  }

  const missing = requirement.requiredPackIds.filter((id) => !snapshot.packIds.includes(id))
  if (missing.length > 0) {
    return { state: 'connected_needs_configure', missingRequiredPackIds: missing, equippedAgentIds: [] }
  }

  if (snapshot.reviewRequired) {
    return { state: 'needs_policy_review', missingRequiredPackIds: [], equippedAgentIds: snapshot.directAgentIds }
  }

  if (snapshot.directAgentIds.length === 0) {
    return { state: 'configured_not_granted', missingRequiredPackIds: [], equippedAgentIds: [] }
  }

  return { state: 'equipped', missingRequiredPackIds: [], equippedAgentIds: snapshot.directAgentIds }
}
