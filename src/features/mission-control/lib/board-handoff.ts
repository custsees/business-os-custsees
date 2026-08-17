import type { MissionTask, FixtureTaskStatus } from '../types'

/**
 * "Send to board" status mapping (mission-control epic, PRP 04 §2). The
 * fixture vocabulary and the real board's `TaskStatus`
 * (`src/types/database.ts:496`) only share three values —
 * `urgent`/`blocked` have no board equivalent. Never map to `in_progress`
 * (would falsely claim work started), `archived`, or the pre-existing
 * `'review'` PATCH accepts but no board column renders
 * (`src/app/api/tasks/route.ts:114` — a known inconsistency, not
 * reproduced here).
 */
export type BoardTaskStatus = 'backlog' | 'todo' | 'done'

export interface StatusMapping {
  boardStatus: BoardTaskStatus
  /** True when the source status has no board equivalent — the UI must
   * say so before sending, not silently downgrade. */
  statusNotCarried: boolean
}

const STATUS_MAP: Record<FixtureTaskStatus, StatusMapping> = {
  todo: { boardStatus: 'todo', statusNotCarried: false },
  backlog: { boardStatus: 'backlog', statusNotCarried: false },
  done: { boardStatus: 'done', statusNotCarried: false },
  urgent: { boardStatus: 'todo', statusNotCarried: true },
  blocked: { boardStatus: 'todo', statusNotCarried: true },
}

export function mapStatusToBoard(status: FixtureTaskStatus): StatusMapping {
  return STATUS_MAP[status]
}

export interface SendToBoardPayload {
  title: string
  description: string
  status: BoardTaskStatus
  due_at?: string
}

/** Builds the `POST /api/tasks` body for a copy-forward send. The task
 * stays in Mission Control — this is a copy, not a move (epic decision 2)
 * — so PRP 03's Reset semantics are untouched by sending. */
export function buildSendToBoardPayload(task: MissionTask): SendToBoardPayload {
  const { boardStatus } = mapStatusToBoard(task.status)

  const parts: string[] = []
  if (task.description) parts.push(task.description)
  if (task.source !== 'manual') {
    parts.push(`Source: ${task.source}${task.person ? ` · ${task.person}` : ''}`)
  }
  if (task.status === 'blocked' && task.waitingOn) {
    parts.push(`Waiting on: ${task.waitingOn}`)
  }
  if (task.url) parts.push(`Link: ${task.url}`)

  return {
    title: task.title,
    description: parts.join('\n\n'),
    status: boardStatus,
    due_at: task.dueAt,
  }
}
