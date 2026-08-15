'use client'

import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import type { MissionTask, FixtureTaskStatus } from '../../types'
import { TaskCard } from './TaskCard'
import { PAPER_STATUS_EDGE } from './colors'

// Fixed column order — the fixture vocabulary as-is, matching the hud skin's
// TaskBoard (mission-control-skins epic, PRP 02 keeps the same order across
// skins; only presentation differs).
const STATUS_ORDER: readonly FixtureTaskStatus[] = ['urgent', 'todo', 'blocked', 'backlog', 'done']

export function TaskBoard({ tasks, onSelectTask }: { tasks: readonly MissionTask[]; onSelectTask: (id: string) => void }) {
  const t = useTranslations('missionControl')

  if (tasks.length === 0) {
    return <p className="mc-empty">{t('empty.filtered')}</p>
  }

  return (
    <div className="mc-board mc-settle" style={{ '--mc-d': '480ms' } as CSSProperties}>
      {STATUS_ORDER.map((status) => {
        const column = tasks.filter((task) => task.status === status)
        return (
          <div
            key={status}
            className={`mc-slab mc-lane ${status === 'done' ? 'mc-lane-done' : ''} ${status === 'backlog' ? 'mc-lane-backlog' : ''}`}
            style={{ '--mc-edge': PAPER_STATUS_EDGE[status] } as CSSProperties}
          >
            <div className="mc-lane-head">
              <span className="mc-bead" aria-hidden="true" />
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
