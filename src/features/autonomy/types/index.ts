import type { AutonomyMode } from '@/lib/modules'

/**
 * Autonomy-map epic (PRP 01) — app-side types for the /autonomia surface.
 * Catalog types (Job, Skill, Department, …) land in PRP 02; this file only
 * carries what the shell/route need to exist on day one.
 */

export type { AutonomyMode }

/** Rail views (PRP 01 §"Rail shell"). All three ship with empty states now;
 * `board` gets real content in PRP 05, `coverage` in PRP 04, `skills` in PRP 06. */
export type AutonomyViewId = 'board' | 'coverage' | 'skills' | 'map'

export const AUTONOMY_VIEW_IDS: readonly AutonomyViewId[] = ['board', 'coverage', 'skills', 'map']

export function isAutonomyViewId(value: string): value is AutonomyViewId {
  return (AUTONOMY_VIEW_IDS as readonly string[]).includes(value)
}

// ── Overlay state (PRP 04) ───────────────────────────────────────────────

export type AutonomyStatus = 'not_started' | 'in_development' | 'live'

export const AUTONOMY_STATUSES: readonly AutonomyStatus[] = ['not_started', 'in_development', 'live']

export type AutonomyLinkedKind = 'skill' | 'agent' | 'cron'

/** One row per job this installation has touched. A job with no row is
 * 'not_started' with no notes/link — same "absent means default" posture
 * as installation_modules (PRP 01). */
export interface AutonomyJobState {
  jobId: string
  status: AutonomyStatus
  notes: string | null
  linkedKind: AutonomyLinkedKind | null
  linkedRef: string | null
  /** Denormalized at link time so a member session (no Deck access) can still
   * see what a job is linked to. Goes stale if the artifact is renamed. */
  linkedLabel: string | null
  selfReported: boolean
  projectId: string | null
  updatedBy: string | null
  updatedAt: string
}

export interface AutonomyProgress {
  total: number
  byStatus: Record<AutonomyStatus, number>
  /** 'live' splits into evidenced (linked) vs self-reported — a progress
   * number that can't distinguish the two is worse than no number. */
  live: { evidenced: number; selfReported: number }
  byDepartment: Record<string, { total: number; live: number; inDevelopment: number }>
  byAutonomy: Record<'manual' | 'assisted' | 'autonomous', { total: number; live: number }>
}
