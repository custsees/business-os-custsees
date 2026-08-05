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
