import slackJson from './slack.json'
import gmailJson from './gmail.json'
import calendarJson from './calendar.json'
import tasksJson from './tasks.json'
import type { SlackMessage, GmailMessage, CalendarEvent, FixtureTask, MissionTask } from '../types'

/**
 * Fixture data layer (mission-control epic, PRP 02). Statically bundled,
 * never fetched — same pattern as `src/features/autonomy/data`. Every
 * record here is fictional workshop data; see `./README.md` for the
 * source's own provenance notice, which travels with these files verbatim.
 *
 * All four fixture files share one instant. Fixture-derived "now" is
 * ALWAYS this constant, never `new Date()` — the fixtures are pinned to
 * 2026-08-11 and rendering them against the real clock would open the page
 * with an empty schedule and every deadline overdue. Real board tasks
 * (PRP 04) use the real clock; the two never render in one shared list, so
 * the mixed time bases never have to reconcile visually.
 */
export const FIXTURE_REFERENCE_DATE = '2026-08-11T09:30:00-05:00' as const
export const FIXTURE_TIME_ZONE = 'America/Chicago' as const
export const FIXTURE_NOW = new Date(FIXTURE_REFERENCE_DATE)

export const FIXTURE_SLACK_MESSAGES: readonly SlackMessage[] = slackJson.messages as SlackMessage[]
export const FIXTURE_GMAIL_MESSAGES: readonly GmailMessage[] = gmailJson.messages as GmailMessage[]
export const FIXTURE_CALENDAR_EVENTS: readonly CalendarEvent[] = calendarJson.events as CalendarEvent[]
export const FIXTURE_TASKS: readonly FixtureTask[] = tasksJson.tasks as FixtureTask[]

/** Fixture tasks widened to `MissionTask` shape, `origin: 'fixture'`. This
 * is the seed the store hydrates from on first run, and what Reset (PRP 03)
 * restores exactly. */
export function fixtureTasksAsMissionTasks(): MissionTask[] {
  return FIXTURE_TASKS.map((task) => ({ ...task, origin: 'fixture' as const }))
}
