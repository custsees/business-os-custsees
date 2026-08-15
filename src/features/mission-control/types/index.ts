/**
 * Mission Control's fixture data shapes (mission-control epic, PRP 02).
 * Mirrors the JSON files in `../data/` field-for-field — see that
 * directory's README.md for the fictional-data provenance notice these
 * types describe.
 */

export type FixtureTaskStatus = 'urgent' | 'todo' | 'blocked' | 'backlog' | 'done'
export type FixtureSource = 'slack' | 'gmail' | 'calendar' | 'manual'

export interface FixtureTask {
  id: string
  title: string
  description: string
  status: FixtureTaskStatus
  source: FixtureSource
  person: string
  dueAt: string
  sourceId: string
  url: string
  waitingOn?: string
}

export interface SlackMessage {
  id: string
  source: 'slack'
  channel: string
  author: string
  sentAt: string
  text: string
  needsResponse: boolean
  url: string
}

export interface GmailMessage {
  id: string
  source: 'gmail'
  from: string
  subject: string
  preview: string
  receivedAt: string
  needsResponse: boolean
  url: string
}

export interface CalendarEvent {
  id: string
  source: 'calendar'
  title: string
  startsAt: string
  endsAt: string
  attendees: string[]
  location: string
  url: string
}

/**
 * A Mission Control task, as held in the persisted store — a `FixtureTask`
 * plus provenance fields the fixture JSON itself doesn't carry.
 * `origin: 'user'` is the ONLY reliable "did a person create this" marker
 * — `source: 'manual'` is NOT, because two fixture rows (`task-011`,
 * `task-012`) already ship with `source: 'manual'`. Confusing the two would
 * make Refresh silently delete a user's own tasks. See PRP 03 §1.
 */
export interface MissionTask extends FixtureTask {
  origin: 'fixture' | 'user'
  /** Set once a task has been sent to the real board (PRP 04). */
  boardTaskId?: string
}
