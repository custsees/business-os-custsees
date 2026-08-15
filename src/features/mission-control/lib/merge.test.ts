import { describe, it, expect } from 'vitest'
import { refreshTasks, resetTasks, buildUserTask } from './merge'
import { fixtureTasksAsMissionTasks } from '../data'
import type { MissionTask } from '../types'

// Highest-risk logic in the epic (README hazard: getting this wrong
// silently deletes a user's own tasks), tested against the REAL fixture
// file rather than synthetic data.

describe('refreshTasks', () => {
  it('adds nothing when current already has every fixture id', () => {
    const fixtures = fixtureTasksAsMissionTasks()
    const result = refreshTasks(fixtures, fixtures)
    expect(result).toHaveLength(fixtures.length)
  })

  it('adds only the missing fixture ids, appended, never reordering existing entries', () => {
    const fixtures = fixtureTasksAsMissionTasks()
    const partial = fixtures.slice(0, 5)
    const result = refreshTasks(partial, fixtures)
    expect(result).toHaveLength(fixtures.length)
    expect(result.slice(0, 5)).toEqual(partial)
    const addedIds = result.slice(5).map((t) => t.id)
    expect(addedIds).toEqual(fixtures.slice(5).map((t) => t.id))
  })

  it('preserves a status change on an existing fixture task — does not overwrite it', () => {
    const fixtures = fixtureTasksAsMissionTasks()
    const changed = fixtures.map((t) => (t.id === 'task-001' ? { ...t, status: 'done' as const } : t))
    const result = refreshTasks(changed, fixtures)
    const task001 = result.find((t) => t.id === 'task-001')
    expect(task001?.status).toBe('done')
  })

  it('never touches or drops a user-created task, including one with source:manual (colliding with real fixture-manual rows)', () => {
    const fixtures = fixtureTasksAsMissionTasks()
    const userTask = buildUserTask({ title: 'My own task' })
    const current = [...fixtures, userTask]
    const result = refreshTasks(current, fixtures)
    expect(result).toHaveLength(fixtures.length + 1)
    expect(result.find((t) => t.id === userTask.id)).toEqual(userTask)
  })

  it('adds back a user-deleted fixture task on refresh (missing id = re-inserted)', () => {
    const fixtures = fixtureTasksAsMissionTasks()
    const withoutOne = fixtures.filter((t) => t.id !== 'task-005')
    const result = refreshTasks(withoutOne, fixtures)
    expect(result.find((t) => t.id === 'task-005')).toBeDefined()
  })
})

describe('resetTasks', () => {
  it('restores exactly the 17 fixture tasks, including the two source:manual fixture rows', () => {
    const fixtures = fixtureTasksAsMissionTasks()
    const result = resetTasks(fixtures)
    expect(result).toHaveLength(17)
    expect(result.filter((t) => t.source === 'manual' && t.origin === 'fixture')).toHaveLength(2)
  })

  it('drops every user-created task', () => {
    const fixtures = fixtureTasksAsMissionTasks()
    const userTask = buildUserTask({ title: 'Should be discarded' })
    const result = resetTasks(fixtures)
    expect(result.find((t) => t.id === userTask.id)).toBeUndefined()
    expect(result.every((t) => t.origin === 'fixture')).toBe(true)
  })

  it('drops every status override — every task matches its original fixture status', () => {
    const fixtures = fixtureTasksAsMissionTasks()
    const result = resetTasks(fixtures)
    for (const task of result) {
      const original = fixtures.find((f) => f.id === task.id)
      expect(task.status).toBe(original?.status)
    }
  })
})

describe('buildUserTask', () => {
  it('never collides with a task-0NN fixture id', () => {
    const task = buildUserTask({ title: 'x' })
    expect(task.id).not.toMatch(/^task-\d+$/)
    expect(task.id.startsWith('user-')).toBe(true)
  })

  it('produces unique ids across repeated calls', () => {
    const a = buildUserTask({ title: 'a' })
    const b = buildUserTask({ title: 'b' })
    expect(a.id).not.toBe(b.id)
  })

  it('sets origin:user, source:manual, status:todo, and trims the title', () => {
    const task: MissionTask = buildUserTask({ title: '  padded title  ' })
    expect(task.origin).toBe('user')
    expect(task.source).toBe('manual')
    expect(task.status).toBe('todo')
    expect(task.title).toBe('padded title')
  })

  it('defaults description to an empty string when omitted', () => {
    const task = buildUserTask({ title: 'x' })
    expect(task.description).toBe('')
  })
})
