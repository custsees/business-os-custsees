import type { MissionTask } from '../types'
import { fixtureTasksAsMissionTasks } from '../data'

/**
 * The Widgets skin's "Today's momentum" rings (mission-control-skins epic,
 * PRP 03) — three completed/total ratios. Shared and unit-tested (epic
 * hazard 1), even though only one skin renders them today, so the logic
 * never has to be trusted from inside a component.
 *
 * Ring 1 hides a real modelling problem, resolved deliberately: `MissionTask`
 * carries no history, so "urgent tasks now done" is unknowable from the
 * CURRENT task list alone once a task's status has changed away from
 * `urgent`. The immutable fixture SEED (`fixtureTasksAsMissionTasks()`,
 * id-stable) is the source of truth for "started urgent"; the live `tasks`
 * list (matched by id) supplies "is it done now". A consequence worth
 * stating: a task the user marks urgent themselves after creating it never
 * counts toward this ring — user-created tasks always carry a `user-…` id
 * (see `merge.ts`'s `buildUserTask`), which can never match a seed task's
 * `task-0NN` id. The ring measures "the day as it arrived", not every
 * urgent task ever — that's the honest question this data can actually
 * answer without a schema change (see PRP 03's own written trade-off).
 *
 * Rings 2 and 3 don't have this problem: `source` never changes on a task,
 * so both numerator and denominator read directly off the current list.
 */
export interface MomentumRing {
  completed: number
  total: number
  /** `null` when `total` is 0 — a ring with nothing to measure has no
   * ratio, not a fabricated 0% or 100% one. Consumers must render the
   * degraded state rather than dividing by zero. */
  ratio: number | null
}

export interface MomentumRings {
  urgentHandled: MomentumRing
  repliesSent: MomentumRing
  meetingsDone: MomentumRing
}

function toRing(completed: number, total: number): MomentumRing {
  return { completed, total, ratio: total === 0 ? null : completed / total }
}

export function computeMomentum(currentTasks: readonly MissionTask[]): MomentumRings {
  const currentById = new Map(currentTasks.map((task) => [task.id, task]))

  const seedUrgentIds = fixtureTasksAsMissionTasks()
    .filter((task) => task.status === 'urgent')
    .map((task) => task.id)
  const urgentHandledCompleted = seedUrgentIds.filter((id) => currentById.get(id)?.status === 'done').length

  const replySourced = currentTasks.filter((task) => task.source === 'slack' || task.source === 'gmail')
  const calendarSourced = currentTasks.filter((task) => task.source === 'calendar')

  return {
    urgentHandled: toRing(urgentHandledCompleted, seedUrgentIds.length),
    repliesSent: toRing(replySourced.filter((task) => task.status === 'done').length, replySourced.length),
    meetingsDone: toRing(calendarSourced.filter((task) => task.status === 'done').length, calendarSourced.length),
  }
}
