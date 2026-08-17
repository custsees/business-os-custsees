import type { MissionTask } from '../types'
import { FIXTURE_SLACK_MESSAGES, FIXTURE_GMAIL_MESSAGES, FIXTURE_CALENDAR_EVENTS } from '../data'

export interface ResolvedSourceRecord {
  label: string
  text: string
}

/** Turns "a task" into "the Slack message this came from" — the join the
 * PRP calls out as worth getting right (mission-control epic, PRP 03 §4).
 * Returns null for a user-created task (no `sourceId` to resolve) or a
 * fixture task whose `sourceId` doesn't match anything (shouldn't happen
 * against the shipped fixtures, but a broken join must degrade quietly
 * rather than throw). */
export function resolveSourceRecord(task: MissionTask): ResolvedSourceRecord | null {
  if (!task.sourceId) return null

  if (task.source === 'slack') {
    const message = FIXTURE_SLACK_MESSAGES.find((m) => m.id === task.sourceId)
    return message ? { label: `#${message.channel} · ${message.author}`, text: message.text } : null
  }
  if (task.source === 'gmail') {
    const message = FIXTURE_GMAIL_MESSAGES.find((m) => m.id === task.sourceId)
    return message ? { label: message.from, text: `${message.subject} — ${message.preview}` } : null
  }
  if (task.source === 'calendar') {
    const event = FIXTURE_CALENDAR_EVENTS.find((e) => e.id === task.sourceId)
    return event ? { label: event.location, text: event.title } : null
  }
  return null
}
