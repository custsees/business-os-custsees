import type { CustomActionLifecycleState, SafeCustomActionDetail } from '../types'

export type ActionInventoryFilter = 'all' | CustomActionLifecycleState

const STATE_PRIORITY: Record<CustomActionLifecycleState, number> = {
  partially_activated: 0,
  offline: 1,
  rate_limited: 2,
  stale: 3,
  test_failed: 4,
  connection_needed: 5,
  untested: 6,
  ready: 7,
  active: 8,
  disabled: 9,
  revoked: 10,
}

export function filterActionInventory(
  actions: readonly SafeCustomActionDetail[],
  query: string,
  lifecycle: ActionInventoryFilter,
): SafeCustomActionDetail[] {
  const needle = query.trim().toLowerCase()
  return actions
    .filter((action) => lifecycle === 'all' || action.state === lifecycle)
    .filter((action) => !needle || `${action.name} ${action.provider} ${action.endpointHost ?? ''}`.toLowerCase().includes(needle))
    .slice()
    .sort((a, b) => STATE_PRIORITY[a.state] - STATE_PRIORITY[b.state] || a.name.localeCompare(b.name))
}

export function actionRecoveryKey(action: Pick<SafeCustomActionDetail, 'state' | 'endpointConfigured'>): 'reconnect' | 'retest' | 'wait' | null {
  if (action.state === 'revoked' || !action.endpointConfigured || action.state === 'connection_needed') return 'reconnect'
  if (action.state === 'test_failed' || action.state === 'stale') return 'retest'
  if (action.state === 'offline' || action.state === 'rate_limited' || action.state === 'partially_activated') return 'wait'
  return null
}
