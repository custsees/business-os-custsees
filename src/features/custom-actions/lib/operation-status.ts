export type ActionOperationStatus =
  | 'ambiguous_delivery'
  | 'reload_pending'
  | 'cron_pause_pending'
  | 'partial_activation'
  | 'rate_limited'

/** Maps safe API metadata into one recoverable state for the inventory UI. */
export function actionOperationStatusFromResponse(
  httpStatus: number,
  result: Record<string, unknown> | null,
): ActionOperationStatus | null {
  if (result?.error === 'ambiguous_delivery') return 'ambiguous_delivery'
  if (result?.error === 'action_rate_limited') return 'rate_limited'
  if (result?.cronPausePending === true) return 'cron_pause_pending'
  if (result?.reloadPending === true) return 'reload_pending'
  if (httpStatus === 207 || result?.status === 'partially_activated') return 'partial_activation'
  return null
}
