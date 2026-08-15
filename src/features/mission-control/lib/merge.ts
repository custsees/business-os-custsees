import type { MissionTask, NewTaskInput } from '../types'

/**
 * Refresh / Reset semantics (mission-control epic, PRP 03) — the source
 * fixtures' own README states the contract verbatim: "Refresh inserts
 * missing fixture records, preserves existing task statuses, and never
 * overwrites user-created manual tasks. Reset deliberately restores the
 * original fictional dataset."
 *
 * Both are pure functions, tested against the real fixture file rather
 * than synthetic data — this is the highest-risk logic in the epic
 * (getting it wrong silently deletes a user's own tasks), so it's isolated
 * from the store entirely rather than inlined into a zustand action.
 */

/** Adds fixture tasks whose id is absent from `current`. Never mutates an
 * existing entry — a status the user changed stays changed, and a
 * user-created task (however it's marked) is never touched, because this
 * only ever ADDS rows for ids that aren't already present. */
export function refreshTasks(current: readonly MissionTask[], fixtures: readonly MissionTask[]): MissionTask[] {
  const currentIds = new Set(current.map((t) => t.id))
  const missing = fixtures.filter((f) => !currentIds.has(f.id))
  return [...current, ...missing]
}

/** Restores the fixture set exactly — drops every user-created task and
 * every status override. That IS the point of Reset; the UI must confirm
 * and name what it's about to discard before calling this. */
export function resetTasks(fixtures: readonly MissionTask[]): MissionTask[] {
  return fixtures.map((f) => ({ ...f }))
}

let nextUserTaskSeq = 0

/** `task-0NN` is the fixture id shape — prefixing with `user-` makes a
 * collision structurally impossible, not just unlikely. */
export function buildUserTask(input: NewTaskInput): MissionTask {
  nextUserTaskSeq += 1
  const id = `user-${Date.now()}-${nextUserTaskSeq}`
  return {
    id,
    title: input.title.trim(),
    description: input.description?.trim() ?? '',
    status: 'todo',
    source: 'manual',
    origin: 'user',
    dueAt: input.dueAt,
  }
}
