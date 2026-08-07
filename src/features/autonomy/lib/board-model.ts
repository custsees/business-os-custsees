import type { Catalog, Job, Autonomy } from '../data'

/** Pure catalog → board-cell transform (PRP 05). No state, no framework
 * imports — the (autonomy, wave) grid the CHART view renders. Takes a
 * Catalog explicitly (autonomy-family-mode PRP 01) rather than calling a
 * module-level accessor, so it stays a pure function callers can test
 * without a provider. */

export interface BoardCell {
  wave: 1 | 2 | 3 | 4
  jobs: Job[]
}

export interface BoardLane {
  autonomy: Autonomy
  cells: BoardCell[]
  /** Non-empty only for the manual lane — always_on jobs render in a
   * dedicated band spanning all 4 columns, never inside a stage cell
   * (epic invariant: "always-on jobs are never assigned a stage"). */
  alwaysOnJobs: Job[]
}

export interface BoardModel {
  departmentId: string
  lanes: BoardLane[]
}

const LEVELS: readonly Autonomy[] = ['manual', 'assisted', 'autonomous']
const WAVES = [1, 2, 3, 4] as const

/** Autonomy → lane fill tier (PRP 28 Part 2). Shared by LaneRow (renders the
 * lanes) and Legend (renders matching swatches) so the two can't drift the
 * way `AutonomyLinkedKind` did when it was declared twice
 * (agent-blueprint-taxonomy epic's finding). "manual" gets the dark tier —
 * "darkness = where a human's attention is needed," not "darkness = machine
 * ownership" — see PRP 28 Part 2 for the reasoning.
 *
 * Literal `color-mix()` expressions, NOT `var(--autonomy-tier-*)` tokens —
 * a real bug found live after first shipping this as a globals.css :root
 * token: --active-dept-color is set locally on BoardView's wrapper div, but
 * a custom property declared at :root computes its value ONCE there (using
 * :root's own, unset --active-dept-color, which fell back to a hardcoded
 * default) and that stale computed value is what inherits down — CSS
 * doesn't re-run the formula per descendant. Embedding the formula directly
 * in the element's own inline style (as LaneRow's card/hover/active
 * overrides already correctly did) makes var(--active-dept-color) resolve
 * against THAT element's own inherited value instead. */
export const LANE_TIER_VAR: Record<Autonomy, string> = {
  manual: 'color-mix(in srgb, var(--active-dept-color, var(--dept-operations)) 45%, black)',
  assisted: 'color-mix(in srgb, var(--active-dept-color, var(--dept-operations)) 14%, var(--card))',
  autonomous: 'color-mix(in srgb, var(--active-dept-color, var(--dept-operations)) 5%, var(--card))',
}

export function buildBoardModel(catalog: Catalog, departmentId: string, locale: 'es' | 'en'): BoardModel {
  const jobs = catalog.getJobsByDepartment(departmentId, locale)

  const lanes: BoardLane[] = LEVELS.map((autonomy) => {
    const laneJobs = jobs.filter((j) => j.autonomy === autonomy)
    const staged = laneJobs.filter((j) => j.presentation === 'staged')
    const alwaysOnJobs = laneJobs.filter((j) => j.presentation === 'always_on')
    const cells: BoardCell[] = WAVES.map((wave) => ({
      wave,
      jobs: staged.filter((j) => j.wave === wave),
    }))
    return { autonomy, cells, alwaysOnJobs }
  })

  return { departmentId, lanes }
}
