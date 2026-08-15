'use client'

import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import type { MissionTask } from '../../types'
import { HUD_SOURCE_HUE } from './colors'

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
      className={`mc-card ${task.status === 'done' ? 'mc-done' : ''}`}
      style={{ '--mc-sd-rgb': HUD_SOURCE_HUE[task.source] } as CSSProperties}
    >
      <p className="mc-t">{task.title}</p>
      <div className="mc-meta">
        <span className="mc-src-pill">{t(`filters.${task.source}`)}</span>
        {task.person && <span>{task.person}</span>}
        {formatDue(task.dueAt) && <span>· {formatDue(task.dueAt)}</span>}
      </div>
      {task.status === 'blocked' && task.waitingOn && (
        <p className="mc-warn-line">{t('waitingOnPerson', { person: task.waitingOn })}</p>
      )}
    </button>
  )
}
