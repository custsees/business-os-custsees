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
 * A Mission Control task, as held in the persisted store. NOT
 * `FixtureTask` verbatim — a user-created task (PRP 03) has no
 * `sourceId`/`url` (nothing external to link to) and the manual-creation
 * form only collects title/description/due, so `person`, `dueAt`,
 * `sourceId`, and `url` are all optional here even though every FIXTURE
 * task happens to have them.
 *
 * `origin: 'user'` is the ONLY reliable "did a person create this" marker
 * — `source: 'manual'` is NOT, because two fixture rows (`task-011`,
 * `task-012`) already ship with `source: 'manual'`. Confusing the two would
 * make Refresh silently delete a user's own tasks. See PRP 03 §1.
 */
export interface MissionTask {
  id: string
  title: string
  description: string
  status: FixtureTaskStatus
  source: FixtureSource
  origin: 'fixture' | 'user'
  person?: string
  dueAt?: string
  sourceId?: string
  url?: string
  waitingOn?: string
  /** Set once a task has been sent to the real board (PRP 04). */
  boardTaskId?: string
}

/** What the manual-creation form actually collects (PRP 03 §5) — title
 * required, everything else optional. No status field: new tasks always
 * start `todo`. */
export interface NewTaskInput {
  title: string
  description?: string
  dueAt?: string
}
