import { startOfWeek, addDays, setHours, setMinutes, setSeconds, setMilliseconds, endOfDay } from 'date-fns'
import weekEn from './data/week.en.json'
import weekEs from './data/week.es.json'
import type { Locale } from '@/i18n/config'

/**
 * Demo calendar fixture (demo-mode epic, PRP 05) — a fictional work week,
 * fully separate from the real `calendar_events` mirror, Google, and
 * Mission Control's own pinned fixtures (PRP 02). Every id is prefixed
 * `demo-`.
 *
 * Deliberately clock-relative (epic hazard 5): every event is expressed as
 * an offset from "the Monday of the current week," resolved against the
 * real clock at read time — never a pinned date. A calendar frozen to one
 * week is empty (and looks broken) the moment that week passes.
 */
export interface DemoCalendarSource {
  id: string
  name: string
  color: string
}

interface DemoEventSeed {
  id: string
  calendarId: string
  title: string
  description: string | null
  location: string | null
  dayOffset: number
  endDayOffset?: number
  startHour: number | null
  endHour: number | null
  allDay: boolean
  attendees: string[] | null
}

export interface DemoEvent {
  id: string
  calendarId: string
  title: string
  description: string | null
  location: string | null
  start: string
  end: string
  allDay: boolean
  attendees: string[] | null
}

interface WeekFixture {
  calendars: DemoCalendarSource[]
  events: DemoEventSeed[]
}

const WEEK_FIXTURES: Record<Locale, WeekFixture> = {
  en: weekEn as WeekFixture,
  es: weekEs as WeekFixture,
}

function atHour(monday: Date, dayOffset: number, hour: number): Date {
  const day = addDays(monday, dayOffset)
  const wholeHour = Math.floor(hour)
  const minutes = Math.round((hour - wholeHour) * 60)
  return setMilliseconds(setSeconds(setMinutes(setHours(day, wholeHour), minutes), 0), 0)
}

function resolveEvent(monday: Date, seed: DemoEventSeed): DemoEvent {
  if (seed.allDay) {
    const start = addDays(monday, seed.dayOffset)
    const end = endOfDay(addDays(monday, seed.endDayOffset ?? seed.dayOffset))
    return {
      id: seed.id,
      calendarId: seed.calendarId,
      title: seed.title,
      description: seed.description,
      location: seed.location,
      start: start.toISOString(),
      end: end.toISOString(),
      allDay: true,
      attendees: seed.attendees,
    }
  }
  return {
    id: seed.id,
    calendarId: seed.calendarId,
    title: seed.title,
    description: seed.description,
    location: seed.location,
    start: atHour(monday, seed.dayOffset, seed.startHour ?? 9).toISOString(),
    end: atHour(monday, seed.dayOffset, seed.endHour ?? 10).toISOString(),
    allDay: false,
    attendees: seed.attendees,
  }
}

export function demoCalendars(locale: Locale): DemoCalendarSource[] {
  return WEEK_FIXTURES[locale].calendars
}

/** Resolves every seed's day/hour offset against the CURRENT week's Monday,
 * so the demo week always lands on whatever week is actually visible. */
export function demoEventsForCurrentWeek(locale: Locale): DemoEvent[] {
  const monday = startOfWeek(new Date(), { weekStartsOn: 1 })
  return WEEK_FIXTURES[locale].events.map((seed) => resolveEvent(monday, seed))
}
