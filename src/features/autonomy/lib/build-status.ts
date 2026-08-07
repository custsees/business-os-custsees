import type { AutonomyStatus } from '../types'

export interface BuildStatusDecision {
  /** Status to send in the PATCH. Omitted entirely when nothing should change,
   * so no redundant autonomy_job_events row is written. */
  status?: 'in_development'
  /** True when this transition would DEMOTE a live job — the caller must get
   * an explicit human confirm first (autonomy-build-job-handoff F2). */
  needsConfirm: boolean
}

/** "Build this job" only ever RAISES status on its own. */
export function nextStatusForBuild(current: AutonomyStatus): BuildStatusDecision {
  switch (current) {
    case 'not_started':
      return { status: 'in_development', needsConfirm: false }
    case 'in_development':
      return { needsConfirm: false }
    case 'live':
      return { status: 'in_development', needsConfirm: true }
  }
}
