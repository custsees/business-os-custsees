'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { RefreshCw, RotateCcw } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useMissionControlStore } from '../../stores/mission-control-store'

/** Refresh is additive and needs no confirmation. Reset is destructive to
 * local work, so it confirms first and names what it discards
 * (mission-control epic, PRP 03 §1). */
export function RefreshResetControls() {
  const t = useTranslations('missionControl')
  const tasks = useMissionControlStore((s) => s.tasks)
  const refresh = useMissionControlStore((s) => s.refresh)
  const reset = useMissionControlStore((s) => s.reset)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  const userTaskCount = tasks.filter((task) => task.origin === 'user').length

  const handleRefresh = () => {
    const before = tasks.length
    refresh()
    const after = useMissionControlStore.getState().tasks.length
    const added = after - before
    setAnnouncement(added > 0 ? t('refresh.added', { count: added }) : t('refresh.noneAdded'))
  }

  const handleReset = () => {
    reset()
    setConfirmOpen(false)
    setAnnouncement(t('reset.done'))
  }

  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={handleRefresh} className="nav-item text-xs">
        <RefreshCw className="size-3.5" /> {t('refresh.button')}
      </button>
      <button type="button" onClick={() => setConfirmOpen(true)} className="nav-item text-xs">
        <RotateCcw className="size-3.5" /> {t('reset.button')}
      </button>
      <span role="status" aria-live="polite" className="sr-only">{announcement}</span>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t('reset.confirmTitle')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={() => setConfirmOpen(false)} className="nav-item text-xs">
              {t('reset.cancel')}
            </button>
            <button type="button" onClick={handleReset} className="rounded-lg bg-error px-3 py-1.5 text-xs font-medium text-white hover:opacity-90">
              {t('reset.confirm')}
            </button>
          </div>
        }
      >
        <p className="text-xs text-muted">{t('reset.confirmBody', { count: userTaskCount })}</p>
      </Modal>
    </div>
  )
}
