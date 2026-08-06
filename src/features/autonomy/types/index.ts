import type { AutonomyMode } from '@/lib/modules'

/**
 * Autonomy-map epic (PRP 01) — app-side types for the /autonomia surface.
 * Catalog types (Job, Blueprint, Department, …) land in that epic's PRP 02;
 * this file only carries what the shell/route need to exist on day one.
 */

export type { AutonomyMode }

/** Rail views (PRP 01 §"Rail shell"). `blueprints` was `skills` until
 * agent-blueprint-taxonomy PRP 02 — renamed along with the catalog data it
 * shows, so the URL (?view=blueprints) matches the surface's own vocabulary
 * instead of re-introducing the "skill" collision this epic exists to fix. */
export type AutonomyViewId = 'board' | 'coverage' | 'blueprints' | 'map'

export const AUTONOMY_VIEW_IDS: readonly AutonomyViewId[] = ['board', 'coverage', 'blueprints', 'map']

export function isAutonomyViewId(value: string): value is AutonomyViewId {
  return (AUTONOMY_VIEW_IDS as readonly string[]).includes(value)
}

// ── Overlay state (PRP 04) ───────────────────────────────────────────────

export type AutonomyStatus = 'not_started' | 'in_development' | 'live'

export const AUTONOMY_STATUSES: readonly AutonomyStatus[] = ['not_started', 'in_development', 'live']

/** 'tool'/'api' added by agent-blueprint-taxonomy PRP 04 — the catalog's
 * Action layer (docs/AGENT-TAXONOMY.md §4) covers more than skill/agent/cron;
 * this widens the evidence-link kind to match. Unlike the other three,
 * neither has a fleet inventory to browse — LinkPicker's manual-entry
 * section is the only way to attach one, not a picked match. */
export type AutonomyLinkedKind = 'skill' | 'agent' | 'cron' | 'tool' | 'api'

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
