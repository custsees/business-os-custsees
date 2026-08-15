import type { MissionTask, SlackMessage, GmailMessage, CalendarEvent } from '../types'
import { FIXTURE_REFERENCE_DATE } from '../data'

/**
 * Pure, unit-testable selectors for the Day-at-a-glance bento
 * (mission-control epic, PRP 02). All sorting compares ISO timestamp
 * strings directly rather than parsing to `Date` — every fixture
 * timestamp shares the same `-05:00` offset, so lexicographic order on the
 * raw string already matches chronological order, with zero risk of the
 * comparison silently reinterpreting a timestamp in the runtime's local
 * time zone (server in one zone, browser in another).
 */

// A user-created task's dueAt is optional (NewTaskInput's due date is
// optional) — sorted last, via the highest possible codepoint, rather than
// `.localeCompare` throwing on `undefined` or an absent due date sorting
// first as if it were most urgent.
function byIsoField<T>(field: (item: T) => string | undefined): (list: readonly T[]) => T[] {
  return (list) => [...list].sort((a, b) => (field(a) ?? '￿').localeCompare(field(b) ?? '￿'))
}

export function topPriorities(tasks: readonly MissionTask[]): MissionTask[] {
  return byIsoField<MissionTask>((t) => t.dueAt)(tasks.filter((t) => t.status === 'urgent'))
}

export function waitingOn(tasks: readonly MissionTask[]): MissionTask[] {
  return byIsoField<MissionTask>((t) => t.dueAt)(tasks.filter((t) => t.status === 'blocked'))
}

export function upcomingDeadlines(tasks: readonly MissionTask[]): MissionTask[] {
  return byIsoField<MissionTask>((t) => t.dueAt)(
    tasks.filter((t) => t.status !== 'done' && Boolean(t.dueAt)),
  )
}

/** "Today" is the fixture reference day (see `data/index.ts`'s FIXTURE_NOW
 * comment) — the calendar date encoded in each ISO string's own
 * `YYYY-MM-DD` prefix, read directly off the raw string rather than through
 * a parsed `Date`'s local-timezone getters. */
const FIXTURE_DAY = FIXTURE_REFERENCE_DATE.slice(0, 10)

export function todaysSchedule(events: readonly CalendarEvent[]): CalendarEvent[] {
  return byIsoField<CalendarEvent>((e) => e.startsAt)(
    events.filter((e) => e.startsAt.slice(0, 10) === FIXTURE_DAY),
  )
}

export interface NeedsResponseItem {
  id: string
  source: 'slack' | 'gmail'
  title: string
  preview: string
  at: string
  url: string
}

/** Normalizes Slack's `{channel, author, text}` and Gmail's
 * `{from, subject, preview}` into one shape the "needs a response" tile
 * can render without knowing which source it came from. */
export function needsResponse(
  slack: readonly SlackMessage[],
  gmail: readonly GmailMessage[],
): NeedsResponseItem[] {
  const fromSlack: NeedsResponseItem[] = slack
    .filter((m) => m.needsResponse)
    .map((m) => ({ id: m.id, source: 'slack', title: `${m.author} · ${m.channel}`, preview: m.text, at: m.sentAt, url: m.url }))

  const fromGmail: NeedsResponseItem[] = gmail
    .filter((m) => m.needsResponse)
    .map((m) => ({ id: m.id, source: 'gmail', title: `${m.from} · ${m.subject}`, preview: m.preview, at: m.receivedAt, url: m.url }))

  return byIsoField<NeedsResponseItem>((m) => m.at)([...fromSlack, ...fromGmail])
}
