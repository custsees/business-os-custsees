import type { Catalog, Locale } from '../data'
import type { AutonomyJobState, AutonomyLinkedKind, AutonomyStatus } from '../types'

/**
 * Demo overlay for the autonomy board (demo-mode epic, PRP 07) — NOT a
 * dataset of its own. The catalog itself (`../data/catalog.json` /
 * `catalog.family.json`) is real, curated product content and ships
 * populated already; what's empty on a fresh installation is the
 * per-installation OVERLAY (`autonomy_job_state`) — status/notes/links.
 * This generates a plausible one, computed from whichever catalog and mode
 * is actually active (epic decision: never hardcoded to business — the
 * `autonomy-family-mode` epic already paid once for a "business-only"
 * assumption elsewhere in this codebase).
 *
 * Deliberately excludes `always_on` jobs — those stay human "forever" by
 * the catalog's own definition (`docs/AUTONOMY-MAP.md`), so marking one
 * `live` would misrepresent what that field means, not just invent a
 * number.
 */

const LINK_KINDS: AutonomyLinkedKind[] = ['skill', 'agent', 'cron', 'tool', 'api']

export function demoAutonomyOverlay(catalog: Catalog, locale: Locale): Record<string, AutonomyJobState> {
  const jobs = catalog.getJobs(locale, { presentation: 'staged' })
  const now = new Date().toISOString()
  const overlay: Record<string, AutonomyJobState> = {}
  // The FIRST several live jobs each get a DIFFERENT kind, cycling through
  // every value once before repeating — guarantees full kind coverage
  // whenever there are at least `LINK_KINDS.length` live jobs, rather than
  // leaving it to chance (the family catalog, ~2x smaller than business,
  // wasn't reliably hitting all 5 kinds under a modulo-sampled subset).
  let liveJobsSeen = 0

  jobs.forEach((job, i) => {
    const bucket = i % 8
    let status: AutonomyStatus
    if (bucket === 0 || bucket === 1) status = 'live'
    else if (bucket >= 2 && bucket <= 4) status = 'in_development'
    else return // leave absent — 'not_started' is the honest default for an absent row

    let linked = false
    let kind: AutonomyLinkedKind | null = null
    if (status === 'live') {
      linked = liveJobsSeen < LINK_KINDS.length || liveJobsSeen % 3 === 0
      kind = linked ? LINK_KINDS[liveJobsSeen % LINK_KINDS.length] : null
      liveJobsSeen++
    }

    overlay[job.id] = {
      jobId: job.id,
      status,
      notes: null,
      linkedKind: kind,
      linkedRef: linked ? `demo-${kind}-${job.id}` : null,
      linkedLabel: linked ? job.name : null,
      selfReported: false,
      projectId: null,
      updatedBy: null,
      updatedAt: now,
    }
  })

  return overlay
}
