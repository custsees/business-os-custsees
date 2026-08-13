export interface LifecycleFacts {
  endpointConfigured: boolean
  isActive: boolean
  revokedAt: string | null
  definitionVersion: number
  lastTestedVersion: number | null
  lastTestOk: boolean | null
  offline?: boolean
  rateLimited?: boolean
  partiallyActivated?: boolean
}

export function deriveLifecycleState(facts: LifecycleFacts): string {
  if (facts.partiallyActivated) return 'partially_activated'
  if (facts.offline) return 'offline'
  if (facts.rateLimited) return 'rate_limited'
  if (facts.revokedAt) return 'revoked'
  if (!facts.endpointConfigured) return 'connection_needed'
  if (facts.lastTestOk === true && facts.lastTestedVersion !== facts.definitionVersion) return 'stale'
  if (facts.isActive && facts.lastTestOk === true && facts.lastTestedVersion === facts.definitionVersion) return 'active'
  if (facts.lastTestOk === true && facts.lastTestedVersion === facts.definitionVersion) return 'ready'
  if (facts.lastTestOk === false) return 'test_failed'
  return 'untested'
}

export function isActivationReady(facts: LifecycleFacts): boolean {
  return !facts.isActive && !facts.revokedAt && facts.endpointConfigured && facts.lastTestOk === true && facts.lastTestedVersion === facts.definitionVersion
}
