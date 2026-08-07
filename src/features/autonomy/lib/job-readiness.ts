import type { AutonomyStatus } from '../types'

export interface JobTaskCounts {
  open: number
  total: number
}

/**
 * True when a job's project has delivered work and nothing is left open —
 * the moment to ask for the evidence link that takes it to 'live'
 * (autonomy-task-loop-closure PRP 02).
 *
 * All three clauses matter:
 *  - total > 0    excludes a never-built job; 0/0 is indistinguishable from
 *                 "finished" on the open count alone, which is exactly why
 *                 total_task_count was added (autonomy build-job epic).
 *  - open === 0   the completion signal itself.
 *  - not live     never nudge a job that is already done.
 */
export function isReadyToGoLive(counts: JobTaskCounts | null, status: AutonomyStatus): boolean {
  if (!counts) return false
  if (status === 'live') return false
  return counts.total > 0 && counts.open === 0
}
