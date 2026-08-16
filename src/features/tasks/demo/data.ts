import boardEn from './data/board.en.json'
import boardEs from './data/board.es.json'
import type { Locale } from '@/i18n/config'

/**
 * Demo board fixture (demo-mode epic, PRP 04) — fictional projects and
 * tasks for `/board`'s demo tree. Fully separate from the real
 * `tasks`/`projects` tables and from Mission Control's own fixtures (PRP
 * 02) — this data never merges with either. Every id is prefixed `demo-`
 * so a demo row is identifiable anywhere by inspection, per the epic's own
 * README.
 */
export type DemoTaskStatus = 'backlog' | 'todo' | 'in_progress' | 'done'

export interface DemoProject {
  id: string
  name: string
  color: string
}

export interface DemoTaskSeed {
  id: string
  title: string
  description: string
  status: DemoTaskStatus
  projectId: string | null
  /** Offset in days from "now" at generation time — negative is overdue.
   * `null` means no due date. Never a pinned absolute date (epic hazard 5):
   * a demo board frozen to one date reads as broken the moment that date
   * passes. */
  dueOffsetDays: number | null
}

export interface DemoTask {
  id: string
  title: string
  description: string
  status: DemoTaskStatus
  projectId: string | null
  dueAt: string | null
}

interface BoardFixture {
  projects: DemoProject[]
  tasks: DemoTaskSeed[]
}

const BOARD_FIXTURES: Record<Locale, BoardFixture> = {
  en: boardEn as BoardFixture,
  es: boardEs as BoardFixture,
}

const DAY_MS = 86_400_000

function resolveDueAt(offsetDays: number | null): string | null {
  if (offsetDays === null) return null
  return new Date(Date.now() + offsetDays * DAY_MS).toISOString()
}

export function demoProjects(locale: Locale): DemoProject[] {
  return BOARD_FIXTURES[locale].projects
}

/** Resolves every seed's relative `dueOffsetDays` against the real clock at
 * call time, so the board never shows a board frozen to a fixed date. */
export function demoTasksAsOfNow(locale: Locale): DemoTask[] {
  return BOARD_FIXTURES[locale].tasks.map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status,
    projectId: task.projectId,
    dueAt: resolveDueAt(task.dueOffsetDays),
  }))
}
