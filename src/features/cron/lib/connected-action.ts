import type { CustomActionLifecycleState, SafeCustomActionDetail } from '@/features/custom-actions'

export interface CronConnectedAction {
  id: string
  name: string
  state: CustomActionLifecycleState
}

/** Adds only safe Action state to the schedule that was generated for it. */
export function attachConnectedActionReferences<T extends { id: string }>(
  jobs: readonly T[],
  actions: readonly SafeCustomActionDetail[],
): Array<T & { connectedAction?: CronConnectedAction }> {
  const byCronId = new Map(actions
    .filter((action) => action.generatedCronId)
    .map((action) => [action.generatedCronId!, { id: action.id, name: action.name, state: action.state }]))
  return jobs.map((job) => {
    const connectedAction = byCronId.get(job.id)
    return connectedAction ? { ...job, connectedAction } : job
  })
}
