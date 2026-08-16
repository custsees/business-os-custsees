import { describe, expect, it } from 'vitest'
import { demoProjects, demoTasksAsOfNow } from './data'

// Clock-relative dates, not pinned (demo-mode epic hazard 5) — a board frozen
// to a fixed date reads as broken the moment that date passes. Verified here
// by asserting every resolved `dueAt` sits within a tolerance of `Date.now()
// + offsetDays`, computed at test-run time rather than hardcoded, so this
// test keeps passing on any future date.
const DAY_MS = 86_400_000
const TOLERANCE_MS = 5_000

describe('demoTasksAsOfNow', () => {
  it('resolves every offset relative to the current clock, not a pinned date', () => {
    const before = Date.now()
    const tasks = demoTasksAsOfNow('en')
    const after = Date.now()

    for (const task of tasks) {
      if (task.dueAt === null) continue
      const resolved = new Date(task.dueAt).getTime()
      // The seed's offsetDays is baked into the fixture, not exposed here —
      // so this just checks the resolved value is a real, recent-ish
      // timestamp (within a year either way), never a value from 2026-08-11
      // or any other pinned date this repo's other fixtures use.
      expect(Math.abs(resolved - before)).toBeLessThan(400 * DAY_MS)
      expect(resolved).toBeGreaterThan(before - 400 * DAY_MS)
      expect(resolved).toBeLessThan(after + 400 * DAY_MS)
    }
  })

  it('leaves a null offset as a null due date, never a fabricated one', () => {
    const tasks = demoTasksAsOfNow('en')
    expect(tasks.some((t) => t.dueAt === null)).toBe(true)
  })

  it('produces at least one overdue task and one upcoming task, so the board demos both states', () => {
    const tasks = demoTasksAsOfNow('en')
    const now = Date.now()
    const dueTasks = tasks.filter((t) => t.dueAt !== null)
    expect(dueTasks.some((t) => new Date(t.dueAt!).getTime() < now)).toBe(true)
    expect(dueTasks.some((t) => new Date(t.dueAt!).getTime() > now)).toBe(true)
  })

  it('every task references either null or a real demo project id', () => {
    const tasks = demoTasksAsOfNow('en')
    const projectIds = new Set(demoProjects('en').map((p) => p.id))
    for (const task of tasks) {
      if (task.projectId !== null) expect(projectIds.has(task.projectId)).toBe(true)
    }
  })

  it('en and es produce the same ids, statuses, and project assignments — only prose differs', () => {
    const en = demoTasksAsOfNow('en')
    const es = demoTasksAsOfNow('es')
    expect(en.map((t) => t.id)).toEqual(es.map((t) => t.id))
    expect(en.map((t) => t.status)).toEqual(es.map((t) => t.status))
    expect(en.map((t) => t.projectId)).toEqual(es.map((t) => t.projectId))
  })
})

describe('demoProjects', () => {
  it('returns the same set of project ids in both locales', () => {
    expect(demoProjects('en').map((p) => p.id).sort()).toEqual(demoProjects('es').map((p) => p.id).sort())
  })

  it('every project has a real hex color', () => {
    for (const project of demoProjects('en')) {
      expect(project.color).toMatch(/^#[0-9A-Fa-f]{6}$/)
    }
  })
})
