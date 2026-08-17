'use client'

import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import type { MissionTask, FixtureTaskStatus } from '../../types'
import { TaskCard } from './TaskCard'
import { HUD_STATUS_HUE } from './colors'

// Fixed column order — the fixture vocabulary as-is. The real board's own
// in_progress/archived vocabulary must not leak in here (mission-control
// epic, PRP 03 §2).
const STATUS_ORDER: readonly FixtureTaskStatus[] = ['urgent', 'todo', 'blocked', 'backlog', 'done']

export function TaskBoard({ tasks, onSelectTask }: { tasks: readonly MissionTask[]; onSelectTask: (id: string) => void }) {
  const t = useTranslations('missionControl')

  if (tasks.length === 0) {
    return <p className="mc-empty">{t('empty.filtered')}</p>
  }

  return (
    <div className="mc-board mc-in" style={{ '--mc-d': '340ms' } as CSSProperties}>
      {STATUS_ORDER.map((status) => {
        const column = tasks.filter((task) => task.status === status)
        return (
          <div key={status} style={{ '--mc-ln-rgb': HUD_STATUS_HUE[status] } as CSSProperties}>
            <div className="mc-lane-head">
              <h4>{t(`board.status.${status}`)}</h4>
              <span className="mc-lane-count mc-num">{column.length}</span>
            </div>
            {column.map((task) => (
              <TaskCard key={task.id} task={task} onSelect={() => onSelectTask(task.id)} />
            ))}
          </div>
        )
      })}
    </div>
  )
}
