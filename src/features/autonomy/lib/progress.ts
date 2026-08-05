import type { Catalog, Job } from '../data'
import type { AutonomyJobState, AutonomyProgress, AutonomyStatus } from '../types'

/**
 * Derived progress over catalog + overlay state (PRP 04). Pure — no
 * fetching, no framework imports. Scope is explicit: `total` includes
 * always_on jobs by default, following the accessor rule from PRP 02 (§3's
 * "trap that caught the original" — an implicit exclusion is how the source
 * got three of seven department summaries wrong). Takes a Catalog explicitly
 * (autonomy-family-mode PRP 01) so progress is computed against whichever
 * catalog is active, not a hardcoded singleton.
 */
export function computeProgress(
  catalog: Catalog,
  locale: 'es' | 'en',
  stateByJobId: Map<string, AutonomyJobState>,
): AutonomyProgress {
  const jobs = catalog.getJobs(locale)
  return computeProgressForJobs(jobs, stateByJobId)
}

export function computeProgressForJobs(
  jobs: Job[],
  stateByJobId: Map<string, AutonomyJobState>,
): AutonomyProgress {
  const byStatus: Record<AutonomyStatus, number> = { not_started: 0, in_development: 0, live: 0 }
  const live = { evidenced: 0, selfReported: 0 }
  const byDepartment: AutonomyProgress['byDepartment'] = {}
  const byAutonomy: AutonomyProgress['byAutonomy'] = {
    manual: { total: 0, live: 0 },
    assisted: { total: 0, live: 0 },
    autonomous: { total: 0, live: 0 },
  }

  for (const job of jobs) {
    const state = stateByJobId.get(job.id)
    const status: AutonomyStatus = state?.status ?? 'not_started'
    byStatus[status]++

    byDepartment[job.department] ??= { total: 0, live: 0, inDevelopment: 0 }
    byDepartment[job.department].total++
    if (status === 'live') byDepartment[job.department].live++
    if (status === 'in_development') byDepartment[job.department].inDevelopment++

    byAutonomy[job.autonomy].total++
    if (status === 'live') {
      byAutonomy[job.autonomy].live++
      if (state?.linkedRef) live.evidenced++
      else live.selfReported++
    }
  }

  return { total: jobs.length, byStatus, live, byDepartment, byAutonomy }
}

/** Jobs marked live with no linked artifact — surfaced in the coverage view
 * per the epic's honesty rule (never let a progress number silently blend
 * evidenced and self-reported claims). */
export function unevidencedLiveJobs(jobs: Job[], stateByJobId: Map<string, AutonomyJobState>): Job[] {
  return jobs.filter((j) => {
    const state = stateByJobId.get(j.id)
    return state?.status === 'live' && !state.linkedRef
  })
}
