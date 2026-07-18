import type { TaskPriority, TaskStatus } from '@/types/database'
import { formatDate } from '@/lib/format/date'
import type { Locale } from '@/i18n/config'

// `label` holds a suffix into the tasks.priority.* / tasks.status.* / tasks.estimate.*
// message namespaces (NOT literal display text) — call t(cfg.label) at the render site.
export const PRIORITY_CONFIG: Record<TaskPriority, { label: string; icon: string; color: string; bgColor: string }> = {
  0: { label: 'none', icon: '—', color: 'text-muted/80', bgColor: 'bg-card' },
  1: { label: 'urgent', icon: '🔴', color: 'text-red-400', bgColor: 'bg-red-500/10' },
  2: { label: 'high', icon: '🟠', color: 'text-orange-400', bgColor: 'bg-orange-500/10' },
  3: { label: 'medium', icon: '🟡', color: 'text-yellow-400', bgColor: 'bg-yellow-500/10' },
  4: { label: 'low', icon: '🔵', color: 'text-blue-400', bgColor: 'bg-blue-500/10' },
}

export const STATUS_CONFIG: Record<TaskStatus, { label: string; icon: string; color: string }> = {
  backlog: { label: 'backlog', icon: '○', color: 'text-muted' },
  todo: { label: 'todo', icon: '◐', color: 'text-blue-400' },
  in_progress: { label: 'inProgress', icon: '◑', color: 'text-yellow-400' },
  done: { label: 'done', icon: '●', color: 'text-emerald-400' },
  archived: { label: 'archived', icon: '◌', color: 'text-muted/60' },
}

export const ESTIMATE_OPTIONS = [
  { value: null, label: 'noEstimate' },
  { value: 1, label: 'onePoint' },
  { value: 2, label: 'twoPoints' },
  { value: 3, label: 'threePoints' },
  { value: 5, label: 'fivePoints' },
  { value: 8, label: 'eightPoints' },
  { value: 13, label: 'thirteenPoints' },
  { value: 21, label: 'twentyOnePoints' },
] as const

export function formatDueDate(
  dueAt: string | null,
  t: (key: string, vars?: Record<string, string | number | Date>) => string,
  locale: Locale,
): string | null {
  if (!dueAt) return null
  const date = new Date(dueAt)
  const now = new Date()
  const diff = date.getTime() - now.getTime()
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24))

  if (days < 0) return t('overdue', { days: Math.abs(days) })
  if (days === 0) return t('dueToday')
  if (days === 1) return t('dueTomorrow')
  if (days <= 7) return t('dueInDays', { days })
  return formatDate(date, locale, { month: 'short', day: 'numeric' })
}

export function getDueDateColor(dueAt: string | null): string {
  if (!dueAt) return 'text-muted/80'
  const date = new Date(dueAt)
  const now = new Date()
  const diff = date.getTime() - now.getTime()
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24))

  if (days < 0) return 'text-red-400'
  if (days === 0) return 'text-orange-400'
  if (days <= 2) return 'text-yellow-400'
  return 'text-muted'
}
