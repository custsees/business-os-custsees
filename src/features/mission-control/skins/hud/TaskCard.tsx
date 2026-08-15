'use client'

import { useTranslations } from 'next-intl'
import type { MissionTask } from '../../types'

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
      className="card-interactive w-full p-2.5 text-left"
    >
      <p className="text-xs font-medium text-foreground">{task.title}</p>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
        <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-primary">{t(`filters.${task.source}`)}</span>
        {task.person && <span>{task.person}</span>}
        {formatDue(task.dueAt) && <span>· {formatDue(task.dueAt)}</span>}
      </div>
      {task.status === 'blocked' && task.waitingOn && (
        <p className="mt-1 text-[11px] text-warning">{t('waitingOnPerson', { person: task.waitingOn })}</p>
      )}
    </button>
  )
}
