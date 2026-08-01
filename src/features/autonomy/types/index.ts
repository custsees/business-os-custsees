import type { AutonomyMode } from '@/lib/modules'

/**
 * Autonomy-map epic (PRP 01) — app-side types for the /autonomia surface.
 * Catalog types (Job, Skill, Department, …) land in PRP 02; this file only
 * carries what the shell/route need to exist on day one.
 */

export type { AutonomyMode }

/** Rail views (PRP 01 §"Rail shell"). All three ship with empty states now;
 * `board` gets real content in PRP 05, `coverage` in PRP 04, `skills` in PRP 06. */
export type AutonomyViewId = 'board' | 'coverage' | 'skills'

export const AUTONOMY_VIEW_IDS: readonly AutonomyViewId[] = ['board', 'coverage', 'skills']

export function isAutonomyViewId(value: string): value is AutonomyViewId {
  return (AUTONOMY_VIEW_IDS as readonly string[]).includes(value)
}
