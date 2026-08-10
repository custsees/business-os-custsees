import type { SafeCustomActionDetail } from '@/features/custom-actions'
import type { DeckCustomActionInfo, DeckInventory } from '../types'

/**
 * The daemon knows public Action identity and transcript counts; the app owns
 * lifecycle, provenance, and safe last-use outcome. Merge those read-only
 * views without ever admitting Connection or request fields into Deck data.
 */
export function mergeSafeActionsIntoDeck(
  inventory: DeckInventory | null,
  actions: readonly SafeCustomActionDetail[],
  scannedAt = new Date().toISOString(),
): DeckInventory | null {
  const customActions: DeckCustomActionInfo[] = actions.map((action) => ({
    id: action.id,
    name: action.name,
    description: action.description,
    provider: action.provider,
    state: action.state,
    isActive: action.isActive,
    directAgentIds: action.directAgentIds,
    usedBySkills: action.usedBySkills,
    originJobId: action.originJobId,
    generatedSkillId: action.generatedSkillId,
    generatedCronId: action.generatedCronId,
    invocations: inventory?.customActions.find((item) => item.id === action.id)?.invocations ?? 0,
    lastUsedAt: action.lastUsedAt,
    lastUseOk: action.lastUseOk,
  }))

  if (inventory) return { ...inventory, customActions }
  if (customActions.length === 0) return null
  return {
    scannedAt,
    transcriptsAvailable: false,
    skills: [], agents: [], crons: [], sessions: [], toolUsage: [], customActions,
  }
}
