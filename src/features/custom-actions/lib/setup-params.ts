import { containsRecognizedConnectionSecret } from '@/lib/custom-actions/secrets'
import { getCustomActionRecipe, type CustomActionRecipeId } from './recipes'

export interface ActionSetupContext {
  outcome: string
  provider: CustomActionRecipeId | null
  agentId: string | null
  originJobId: string | null
  scheduleIntent: boolean
  returnTo: '/autonomia' | '/chat' | null
  actionId: string | null
}

const MAX_PUBLIC_CONTEXT_LENGTH = 120

function safePublicValue(value: string | null): string | null {
  const trimmed = value?.trim() ?? ''
  if (!trimmed || trimmed.length > MAX_PUBLIC_CONTEXT_LENGTH || containsRecognizedConnectionSecret(trimmed)) return null
  return trimmed
}

/**
 * Reads only non-secret setup intent from a handoff URL. A Connection URL is
 * intentionally not part of this contract: any secret-bearing value is
 * discarded before it reaches browser state, and the owner enters it only in
 * the protected form field.
 */
export function parseActionSetupContext(params: Pick<URLSearchParams, 'get'>): ActionSetupContext {
  const providerValue = safePublicValue(params.get('provider'))
  const returnValue = params.get('return')
  const actionId = safePublicValue(params.get('actionId'))
  return {
    outcome: safePublicValue(params.get('outcome')) ?? '',
    provider: getCustomActionRecipe(providerValue)?.id ?? null,
    agentId: safePublicValue(params.get('agent')),
    originJobId: safePublicValue(params.get('job')),
    scheduleIntent: params.get('schedule') === 'recurring',
    returnTo: returnValue === '/autonomia' || returnValue === '/chat' ? returnValue : null,
    actionId: actionId && /^[a-z0-9_]{1,120}$/.test(actionId) ? actionId : null,
  }
}
