import { describe, it, expect } from 'vitest'
import { computeMomentum } from './momentum'
import { fixtureTasksAsMissionTasks } from '../data'
import type { MissionTask } from '../types'

// Ground truth read off tasks.json (mission-control-skins epic, PRP 03):
// 17 fixture tasks — 3 urgent (task-001/002/003, slack/slack/gmail), 7
// slack-sourced, 4 gmail-sourced, 4 calendar-sourced, 2 manual-sourced, and
// exactly 3 already `done` (task-014 slack, task-015 gmail, task-016
// calendar). Tested against the real fixture file, not synthetic data —
// same posture as merge.test.ts / selectors.test.ts in this feature.

describe('computeMomentum', () => {
  it('computes all three ratios against the untouched fixture seed', () => {
    const rings = computeMomentum(fixtureTasksAsMissionTasks())

    // None of the 3 seed-urgent tasks are done in the untouched seed itself.
    expect(rings.urgentHandled).toEqual({ completed: 0, total: 3, ratio: 0 })
    // 7 slack + 4 gmail = 11 sourced; 2 of them (task-014, task-015) are done.
    expect(rings.repliesSent).toEqual({ completed: 2, total: 11, ratio: 2 / 11 })
    // 4 calendar-sourced; 1 (task-016) is done.
    expect(rings.meetingsDone).toEqual({ completed: 1, total: 4, ratio: 1 / 4 })
  })

  it('ring 1 reads "started urgent" from the seed, not the current list', () => {
    const tasks = fixtureTasksAsMissionTasks().map((task) =>
      task.id === 'task-001' || task.id === 'task-002' || task.id === 'task-003'
        ? { ...task, status: 'done' as const }
        : task,
    )
    const rings = computeMomentum(tasks)

    // All 3 seed-urgent tasks are now done — full ring, denominator still 3.
    expect(rings.urgentHandled).toEqual({ completed: 3, total: 3, ratio: 1 })
  })

  it('excludes a user-created urgent task from ring 1 entirely — it has no seed id', () => {
    const userUrgent: MissionTask = {
      id: 'user-1755000000-1',
      title: 'Self-flagged urgent thing',
      description: '',
      status: 'urgent',
      source: 'manual',
      origin: 'user',
    }
    const withUserTask = [...fixtureTasksAsMissionTasks(), userUrgent]
    const withoutUserTask = fixtureTasksAsMissionTasks()

    // Denominator is identical whether or not the user's own urgent task is
    // present — it can never join the seed-derived urgent set.
    expect(computeMomentum(withUserTask).urgentHandled).toEqual(computeMomentum(withoutUserTask).urgentHandled)

    const userTaskMarkedDone = withUserTask.map((task) => (task.id === userUrgent.id ? { ...task, status: 'done' as const } : task))
    // Even completed, the user's task still doesn't move ring 1's numerator.
    expect(computeMomentum(userTaskMarkedDone).urgentHandled).toEqual(computeMomentum(withoutUserTask).urgentHandled)
  })

  it('degrades a zero-denominator ring to a null ratio, never NaN or a fabricated full ring', () => {
    const noCalendarTasks = fixtureTasksAsMissionTasks().filter((task) => task.source !== 'calendar')
    const rings = computeMomentum(noCalendarTasks)

    expect(rings.meetingsDone).toEqual({ completed: 0, total: 0, ratio: null })
  })

  it('on a genuinely empty task list, degrades rings 2 and 3 but not ring 1', () => {
    // This is also the exact scenario demo mode off (demo-mode epic, PRP 02)
    // would hit if the rings were ever rendered with `workingTasks = []` —
    // in practice they aren't: the widgets skin's shell doesn't mount
    // `DayAtAGlance`/`MomentumRings` at all while demo is off (the
    // recommended "hide, don't fake" resolution), so this case documents
    // the degenerate values rather than exercising a live code path.
    const rings = computeMomentum([])

    // Ring 1's denominator comes from the fixture SEED, independent of
    // `currentTasks` — it stays 3 even when the current list is empty, so
    // it degrades to ratio 0 (nothing found done), never null.
    expect(rings.urgentHandled).toEqual({ completed: 0, total: 3, ratio: 0 })
    expect(rings.repliesSent.ratio).toBeNull()
    expect(rings.meetingsDone.ratio).toBeNull()
  })

  it('reports a full ring once every sourced task in a filtered set is done', () => {
    const onlyDoneCalendarTasks: MissionTask[] = [
      { id: 'task-016', title: 'x', description: '', status: 'done', source: 'calendar', origin: 'fixture' },
    ]
    const rings = computeMomentum(onlyDoneCalendarTasks)

    expect(rings.meetingsDone).toEqual({ completed: 1, total: 1, ratio: 1 })
  })
})
