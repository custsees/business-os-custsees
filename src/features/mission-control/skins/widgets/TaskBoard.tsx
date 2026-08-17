'use client'

import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import type { MissionTask, FixtureTaskStatus } from '../../types'
import { TaskCard } from './TaskCard'
import { WIDGETS_STATUS_HUE } from './colors'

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
          <div
            key={status}
            className={`mc-lane ${status === 'done' ? 'mc-lane-done' : ''}`}
            style={{ '--mc-ln-rgb': WIDGETS_STATUS_HUE[status] } as CSSProperties}
          >
            <div className="mc-lane-head">
              <span className="mc-lane-dot" aria-hidden="true" />
              <h4 className="mc-lane-title">{t(`board.status.${status}`)}</h4>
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
