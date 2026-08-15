'use client'

import { useTranslations } from 'next-intl'
import { ExternalLink } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import type { MissionTask, FixtureTaskStatus } from '../types'
import { resolveSourceRecord } from '../lib/resolve-source'

const STATUSES: readonly FixtureTaskStatus[] = ['urgent', 'todo', 'blocked', 'backlog', 'done']

export function TaskDetailPanel({
  task,
  onClose,
  onStatusChange,
}: {
  task: MissionTask | null
  onClose: () => void
  onStatusChange: (id: string, status: FixtureTaskStatus) => void
}) {
  const t = useTranslations('missionControl')
  const source = task ? resolveSourceRecord(task) : null

  return (
    <Modal open={task !== null} onClose={onClose} title={task?.title ?? ''}>
      {task && (
        <div className="space-y-3">
          {task.description && <p className="text-xs text-muted">{task.description}</p>}

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <p className="text-[10px] uppercase tracking-wide text-muted/70">{t('detail.status')}</p>
              <select
                value={task.status}
                onChange={(e) => onStatusChange(task.id, e.target.value as FixtureTaskStatus)}
                className="mt-0.5 w-full rounded-lg border border-border-subtle bg-card px-2 py-1 text-xs text-foreground"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{t(`board.status.${s}`)}</option>
                ))}
              </select>
            </div>
            {task.person && (
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted/70">{t('detail.person')}</p>
                <p className="mt-0.5 text-foreground">{task.person}</p>
              </div>
            )}
            <div>
              <p className="text-[10px] uppercase tracking-wide text-muted/70">{t('detail.source')}</p>
              <p className="mt-0.5 text-foreground">{t(`filters.${task.source}`)}</p>
            </div>
            {task.dueAt && (
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted/70">{t('detail.due')}</p>
                <p className="mt-0.5 text-foreground">
                  {new Date(task.dueAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Chicago' })}
                </p>
              </div>
            )}
            {task.status === 'blocked' && task.waitingOn && (
              <div className="col-span-2">
                <p className="text-[10px] uppercase tracking-wide text-muted/70">{t('detail.waitingOn')}</p>
                <p className="mt-0.5 text-foreground">{task.waitingOn}</p>
              </div>
            )}
          </div>

          {source && (
            <div className="rounded-lg border border-border-subtle bg-card/60 p-2.5">
              <p className="text-[10px] uppercase tracking-wide text-muted/70">{source.label}</p>
              <p className="mt-0.5 text-xs text-foreground">{source.text}</p>
            </div>
          )}

          {task.url && (
            <a
              href={task.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
            >
              <ExternalLink className="size-3.5" /> {t('detail.openLink')}
            </a>
          )}
        </div>
      )}
    </Modal>
  )
}
