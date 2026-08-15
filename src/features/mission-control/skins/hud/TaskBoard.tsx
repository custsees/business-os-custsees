'use client'

import { useTranslations } from 'next-intl'
import type { MissionTask, FixtureTaskStatus } from '../../types'
import { TaskCard } from './TaskCard'
import { EmptyCatalog } from '@/features/deck/components/library/EmptyCatalog'

/** Fixed column order — the fixture vocabulary as-is. The real board's
 * own `in_progress`/`archived` vocabulary is a PRP 04 concern and must not
 * leak in here (mission-control epic, PRP 03 §2). */
const STATUS_ORDER: readonly FixtureTaskStatus[] = ['urgent', 'todo', 'blocked', 'backlog', 'done']

export function TaskBoard({ tasks, onSelectTask }: { tasks: readonly MissionTask[]; onSelectTask: (id: string) => void }) {
  const t = useTranslations('missionControl')

  if (tasks.length === 0) {
    return <EmptyCatalog message={t('empty.filtered')} />
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {STATUS_ORDER.map((status) => {
        const column = tasks.filter((task) => task.status === status)
        return (
          <div key={status} className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                {t(`board.status.${status}`)}
              </h3>
              <span className="text-[10px] text-muted/70">{column.length}</span>
            </div>
            <div className="flex flex-col gap-1.5">
              {column.map((task) => (
                <TaskCard key={task.id} task={task} onSelect={() => onSelectTask(task.id)} />
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
