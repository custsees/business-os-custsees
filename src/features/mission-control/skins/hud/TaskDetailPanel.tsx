'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { ExternalLink, Send } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import type { MissionTask, FixtureTaskStatus } from '../../types'
import { resolveSourceRecord } from '../../lib/resolve-source'
import { mapStatusToBoard } from '../../lib/board-handoff'
import { useSendToBoard } from '../../hooks/useSendToBoard'

const STATUSES: readonly FixtureTaskStatus[] = ['urgent', 'todo', 'blocked', 'backlog', 'done']

function SendToBoardSection({ task }: { task: MissionTask }) {
  const t = useTranslations('missionControl.send')
  const { send, sending } = useSendToBoard()
  const [error, setError] = useState<'role' | 'unknown' | null>(null)

  if (task.boardTaskId) {
    return (
      <a href="/board" className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline">
        <ExternalLink className="size-3.5" /> {t('viewOnBoard')}
      </a>
    )
  }

  const { statusNotCarried } = mapStatusToBoard(task.status)

  return (
    <div className="space-y-1.5">
      {statusNotCarried && <p className="text-[11px]" style={{ color: 'rgb(var(--mc-warning-ink))' }}>{t('statusNotCarried')}</p>}
      <button
        type="button"
        disabled={sending}
        onClick={async () => {
          setError(null)
          const result = await send(task)
          if (!result.ok) setError(result.error)
        }}
        className="mc-hud-btn disabled:opacity-60"
      >
        <Send className="size-3.5" /> {t('button')}
      </button>
      {error === 'role' && <p className="text-[11px]" style={{ color: 'rgb(var(--mc-error-ink))' }}>{t('failedRole')}</p>}
      {error === 'unknown' && <p className="text-[11px]" style={{ color: 'rgb(var(--mc-error-ink))' }}>{t('failedUnknown')}</p>}
    </div>
  )
}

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
    <Modal
      open={task !== null}
      onClose={onClose}
      title={task?.title ?? ''}
      backdropClassName="mc-modal-backdrop"
      panelClassName="mc-modal-panel"
    >
      {task && (
        <div className="space-y-3">
          {task.description && <p className="text-xs text-muted">{task.description}</p>}

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <p className="mc-detail-label">{t('detail.status')}</p>
              <select
                value={task.status}
                onChange={(e) => onStatusChange(task.id, e.target.value as FixtureTaskStatus)}
                className="mc-field mt-0.5"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{t(`board.status.${s}`)}</option>
                ))}
              </select>
            </div>
            {task.person && (
              <div>
                <p className="mc-detail-label">{t('detail.person')}</p>
                <p className="mc-detail-value">{task.person}</p>
              </div>
            )}
            <div>
              <p className="mc-detail-label">{t('detail.source')}</p>
              <p className="mc-detail-value">{t(`filters.${task.source}`)}</p>
            </div>
            {task.dueAt && (
              <div>
                <p className="mc-detail-label">{t('detail.due')}</p>
                <p className="mc-detail-value">
                  {new Date(task.dueAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Chicago' })}
                </p>
              </div>
            )}
            {task.status === 'blocked' && task.waitingOn && (
              <div className="col-span-2">
                <p className="mc-detail-label">{t('detail.waitingOn')}</p>
                <p className="mc-detail-value">{task.waitingOn}</p>
              </div>
            )}
          </div>

          {source && (
            <div className="mc-row">
              <p className="mc-detail-label">{source.label}</p>
              <p className="mc-row-t mt-0.5">{source.text}</p>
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

          <div className="border-t border-border-subtle pt-3">
            <SendToBoardSection task={task} />
          </div>
        </div>
      )}
    </Modal>
  )
}
