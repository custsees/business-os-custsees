'use client'

import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import type { MissionTask } from '../../types'
import { PAPER_SOURCE_EDGE } from './colors'

function formatDue(iso: string | undefined): string | null {
  if (!iso) return null
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago',
  })
}

export function TaskCard({ task, onSelect }: { task: MissionTask; onSelect: () => void }) {
  const t = useTranslations('missionControl')

  return (
    <button
      type="button"
      onClick={onSelect}
      className="mc-task"
      style={{ '--mc-src': PAPER_SOURCE_EDGE[task.source] } as CSSProperties}
    >
      <p className="mc-task-title">{task.title}</p>
      <div className="mc-task-meta">
        <span className="mc-task-src">{t(`filters.${task.source}`)}</span>
        {task.person && <span>{task.person}</span>}
        {formatDue(task.dueAt) && <span>· {formatDue(task.dueAt)}</span>}
      </div>
      {task.status === 'blocked' && task.waitingOn && (
        <p className="mc-task-wait">{t('waitingOnPerson', { person: task.waitingOn })}</p>
      )}
    </button>
  )
}
