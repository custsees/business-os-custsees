import { describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULE_DRAFT, describeSchedule, isValidCronExpression, parseScheduleExpression, scheduleExpression } from './schedule-builder'

describe('plain-language cron schedule builder', () => {
  it('creates stable daily, weekday, weekly, and monthly expressions', () => {
    expect(scheduleExpression({ ...DEFAULT_SCHEDULE_DRAFT, preset: 'daily', time: '16:00' })).toBe('0 16 * * *')
    expect(scheduleExpression({ ...DEFAULT_SCHEDULE_DRAFT, preset: 'weekdays', time: '09:30' })).toBe('30 9 * * 1-5')
    expect(scheduleExpression({ ...DEFAULT_SCHEDULE_DRAFT, preset: 'weekly', weekday: 5, time: '16:00' })).toBe('0 16 * * 5')
    expect(scheduleExpression({ ...DEFAULT_SCHEDULE_DRAFT, preset: 'monthly', dayOfMonth: 15, time: '08:00' })).toBe('0 8 15 * *')
  })
  it('round-trips supported expressions in the installation timezone and rejects malformed advanced input', () => {
    expect(parseScheduleExpression('0 16 * * 5')).toMatchObject({ preset: 'weekly', weekday: 5, time: '16:00' })
    expect(scheduleExpression({ ...DEFAULT_SCHEDULE_DRAFT, preset: 'custom', custom: 'not cron' })).toBeNull()
    expect(parseScheduleExpression('99 30 * * *')).toMatchObject({ preset: 'custom', custom: '99 30 * * *' })
    expect(isValidCronExpression('0 16 * * 5')).toBe(true)
    expect(isValidCronExpression('99 30 * * *')).toBe(false)
    // The stored expression is local to the daemon's configured timezone;
    // conversion itself intentionally never applies a browser timezone offset.
    expect(scheduleExpression({ ...DEFAULT_SCHEDULE_DRAFT, preset: 'weekly', weekday: 5, time: '16:00' })).toBe('0 16 * * 5')
    expect(describeSchedule({ ...DEFAULT_SCHEDULE_DRAFT, preset: 'weekly', weekday: 5, time: '16:00' })).toBe('Every week on day 5 at 16:00')
  })
})
