import { describe, expect, it } from 'vitest'
import { startOfWeek } from 'date-fns'
import { demoCalendars, demoEventsForCurrentWeek } from './data'

// Clock-relative dates, not pinned (demo-mode epic hazard 5) — a calendar
// frozen to one week is empty (and looks broken) the moment that week
// passes. Verified by asserting every event lands within the CURRENT
// week's Monday-to-Sunday span, computed at test-run time.
describe('demoEventsForCurrentWeek', () => {
  it('places every event within the current calendar week', () => {
    const monday = startOfWeek(new Date(), { weekStartsOn: 1 })
    const sundayEnd = new Date(monday.getTime() + 7 * 86_400_000)
    const events = demoEventsForCurrentWeek('en')

    expect(events.length).toBeGreaterThan(0)
    for (const event of events) {
      const start = new Date(event.start).getTime()
      expect(start).toBeGreaterThanOrEqual(monday.getTime())
      expect(start).toBeLessThan(sundayEnd.getTime())
    }
  })

  it('resolves a multi-day all-day event to span more than one calendar day', () => {
    const events = demoEventsForCurrentWeek('en')
    const multiDay = events.find((e) => e.allDay && new Date(e.end).getTime() - new Date(e.start).getTime() > 86_400_000)
    expect(multiDay).toBeDefined()
  })

  it('leaves at least one event with attendees and at least one without', () => {
    const events = demoEventsForCurrentWeek('en')
    expect(events.some((e) => e.attendees && e.attendees.length > 0)).toBe(true)
    expect(events.some((e) => !e.attendees)).toBe(true)
  })

  it('every event references a real demo calendar id', () => {
    const events = demoEventsForCurrentWeek('en')
    const calendarIds = new Set(demoCalendars('en').map((c) => c.id))
    for (const event of events) {
      expect(calendarIds.has(event.calendarId)).toBe(true)
    }
  })

  it('en and es produce the same ids, calendars, and timing — only prose differs', () => {
    const en = demoEventsForCurrentWeek('en')
    const es = demoEventsForCurrentWeek('es')
    expect(en.map((e) => e.id)).toEqual(es.map((e) => e.id))
    expect(en.map((e) => e.calendarId)).toEqual(es.map((e) => e.calendarId))
    expect(en.map((e) => e.start)).toEqual(es.map((e) => e.start))
    expect(en.map((e) => e.end)).toEqual(es.map((e) => e.end))
  })
})

describe('demoCalendars', () => {
  it('returns the same set of calendar ids in both locales', () => {
    expect(demoCalendars('en').map((c) => c.id).sort()).toEqual(demoCalendars('es').map((c) => c.id).sort())
  })

  it('every calendar has a real hex color', () => {
    for (const calendar of demoCalendars('en')) {
      expect(calendar.color).toMatch(/^#[0-9A-Fa-f]{6}$/)
    }
  })
})
