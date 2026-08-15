import { describe, it, expect } from 'vitest'
import { mapStatusToBoard, buildSendToBoardPayload } from './board-handoff'
import { fixtureTasksAsMissionTasks } from '../data'
import type { FixtureTaskStatus, MissionTask } from '../types'

const ALL_STATUSES: readonly FixtureTaskStatus[] = ['urgent', 'todo', 'blocked', 'backlog', 'done']
const FORBIDDEN_BOARD_STATUSES = ['in_progress', 'archived', 'review']

describe('mapStatusToBoard', () => {
  it('maps every fixture status to a real board status, never a forbidden one', () => {
    for (const status of ALL_STATUSES) {
      const { boardStatus } = mapStatusToBoard(status)
      expect(['backlog', 'todo', 'done']).toContain(boardStatus)
      expect(FORBIDDEN_BOARD_STATUSES).not.toContain(boardStatus)
    }
  })

  it('maps the three overlapping statuses directly, unflagged', () => {
    expect(mapStatusToBoard('todo')).toEqual({ boardStatus: 'todo', statusNotCarried: false })
    expect(mapStatusToBoard('backlog')).toEqual({ boardStatus: 'backlog', statusNotCarried: false })
    expect(mapStatusToBoard('done')).toEqual({ boardStatus: 'done', statusNotCarried: false })
  })

  it('flags urgent and blocked as not carried, both landing in todo', () => {
    expect(mapStatusToBoard('urgent')).toEqual({ boardStatus: 'todo', statusNotCarried: true })
    expect(mapStatusToBoard('blocked')).toEqual({ boardStatus: 'todo', statusNotCarried: true })
  })
})

describe('buildSendToBoardPayload', () => {
  const fixtures = fixtureTasksAsMissionTasks()

  it('preserves the title verbatim for every real fixture task', () => {
    for (const task of fixtures) {
      expect(buildSendToBoardPayload(task).title).toBe(task.title)
    }
  })

  it('never produces a forbidden board status for any real fixture task', () => {
    for (const task of fixtures) {
      expect(FORBIDDEN_BOARD_STATUSES).not.toContain(buildSendToBoardPayload(task).status)
    }
  })

  it('preserves waitingOn text in the description for a blocked task', () => {
    const blocked = fixtures.find((t) => t.status === 'blocked' && t.waitingOn)
    expect(blocked).toBeDefined()
    const payload = buildSendToBoardPayload(blocked as MissionTask)
    expect(payload.description).toContain(`Waiting on: ${blocked?.waitingOn}`)
  })

  it('includes the source url in the description when present', () => {
    const withUrl = fixtures.find((t) => t.url)
    expect(withUrl).toBeDefined()
    const payload = buildSendToBoardPayload(withUrl as MissionTask)
    expect(payload.description).toContain(withUrl?.url as string)
  })

  it('omits the "Source:" line for a manual task', () => {
    const manual: MissionTask = {
      id: 'user-1', title: 'x', description: '', status: 'todo', source: 'manual', origin: 'user',
    }
    const payload = buildSendToBoardPayload(manual)
    expect(payload.description).not.toContain('Source:')
  })

  it('carries due_at through unchanged', () => {
    const task = fixtures[0]
    expect(buildSendToBoardPayload(task).due_at).toBe(task.dueAt)
  })
})
