'use client'

import { useTranslations } from 'next-intl'
import type { MissionTask } from '../../types'
import { WIDGETS_SOURCE_HUE } from './colors'

function formatDue(iso: string | undefined): string | null {
  if (!iso) return null
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago',
  })
}

export function TaskCard({ task, onSelect }: { task: MissionTask; onSelect: () => void }) {
  const t = useTranslations('missionControl')

  return (
    <button type="button" onClick={onSelect} className="mc-task-row">
      <p className="mc-task-title">{task.title}</p>
      <div className="mc-task-meta">
        <span className="mc-src-badge" style={{ background: WIDGETS_SOURCE_HUE[task.source] }} aria-hidden="true" />
        <span>{t(`filters.${task.source}`)}</span>
        {task.person && <span>· {task.person}</span>}
        {formatDue(task.dueAt) && <span>· {formatDue(task.dueAt)}</span>}
      </div>
      {task.status === 'blocked' && task.waitingOn && (
        <p className="mc-task-meta mc-warn">{t('waitingOnPerson', { person: task.waitingOn })}</p>
      )}
    </button>
  )
}
