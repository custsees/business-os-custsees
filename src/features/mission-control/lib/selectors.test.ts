import { describe, it, expect } from 'vitest'
import {
  topPriorities,
  waitingOn,
  upcomingDeadlines,
  todaysSchedule,
  needsResponse,
} from './selectors'
import {
  FIXTURE_TASKS,
  FIXTURE_SLACK_MESSAGES,
  FIXTURE_GMAIL_MESSAGES,
  FIXTURE_CALENDAR_EVENTS,
  fixtureTasksAsMissionTasks,
} from '../data'

// Selectors are pure and tested against the REAL fixture file, not
// synthetic data — the same idea as the guide glossary's coverage test:
// what matters is that these hold true for the actual shipped dataset.

describe('mission control selectors (real fixture data)', () => {
  const tasks = fixtureTasksAsMissionTasks()

  it('topPriorities returns only urgent tasks, ascending by due time', () => {
    const result = topPriorities(tasks)
    expect(result.length).toBeGreaterThan(0)
    expect(result.every((t) => t.status === 'urgent')).toBe(true)
    for (let i = 1; i < result.length; i++) {
      expect((result[i - 1].dueAt ?? '').localeCompare(result[i].dueAt ?? '')).toBeLessThanOrEqual(0)
    }
  })

  it('waitingOn returns only blocked tasks, each with a waitingOn person', () => {
    const result = waitingOn(tasks)
    expect(result.length).toBeGreaterThan(0)
    expect(result.every((t) => t.status === 'blocked')).toBe(true)
    expect(result.every((t) => Boolean(t.waitingOn))).toBe(true)
  })

  it('upcomingDeadlines excludes done tasks and is sorted ascending', () => {
    const result = upcomingDeadlines(tasks)
    expect(result.every((t) => t.status !== 'done')).toBe(true)
    for (let i = 1; i < result.length; i++) {
      expect((result[i - 1].dueAt ?? '').localeCompare(result[i].dueAt ?? '')).toBeLessThanOrEqual(0)
    }
    // done tasks exist in the fixture; confirm they were genuinely filtered, not just absent
    expect(tasks.some((t) => t.status === 'done')).toBe(true)
  })

  it('todaysSchedule returns only events on the fixture reference day', () => {
    const result = todaysSchedule(FIXTURE_CALENDAR_EVENTS)
    expect(result.length).toBeGreaterThan(0)
    expect(result.every((e) => e.startsAt.startsWith('2026-08-11'))).toBe(true)
    // calendar-005 is on 2026-08-12 and must be excluded
    expect(result.some((e) => e.id === 'calendar-005')).toBe(false)
  })

  it('needsResponse merges slack + gmail, only needsResponse:true, normalized shape', () => {
    const result = needsResponse(FIXTURE_SLACK_MESSAGES, FIXTURE_GMAIL_MESSAGES)
    const expectedCount =
      FIXTURE_SLACK_MESSAGES.filter((m) => m.needsResponse).length +
      FIXTURE_GMAIL_MESSAGES.filter((m) => m.needsResponse).length
    expect(result.length).toBe(expectedCount)
    expect(result.every((m) => m.source === 'slack' || m.source === 'gmail')).toBe(true)
    expect(result.every((m) => m.title.length > 0 && m.preview.length > 0)).toBe(true)
    for (let i = 1; i < result.length; i++) {
      expect(result[i - 1].at.localeCompare(result[i].at)).toBeLessThanOrEqual(0)
    }
  })

  it('FIXTURE_TASKS has exactly 17 rows, matching the source workshop fixture', () => {
    expect(FIXTURE_TASKS.length).toBe(17)
  })
})
