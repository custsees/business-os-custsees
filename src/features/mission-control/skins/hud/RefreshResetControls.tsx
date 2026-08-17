'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { RefreshCw, RotateCcw } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useMissionControlStore } from '../../stores/mission-control-store'

/**
 * Refresh/Reset, HUD skin (mission-control-skins epic, PRP 04). Same
 * semantics and the same `role="status"` live-region announcements as
 * every other skin (epic hazard 11) — only the visual chrome differs.
 */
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
    <div className="mc-hero-actions">
      <button type="button" onClick={handleRefresh} className="mc-hud-btn">
        <RefreshCw className="size-3.5" /> {t('refresh.button')}
      </button>
      <button type="button" onClick={() => setConfirmOpen(true)} className="mc-hud-btn">
        <RotateCcw className="size-3.5" /> {t('reset.button')}
      </button>
      <span role="status" aria-live="polite" className="sr-only">{announcement}</span>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t('reset.confirmTitle')}
        backdropClassName="mc-modal-backdrop"
        panelClassName="mc-modal-panel"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={() => setConfirmOpen(false)} className="mc-hud-btn">
              {t('reset.cancel')}
            </button>
            <button type="button" onClick={handleReset} className="mc-hud-btn" style={{ background: 'var(--error)', color: '#fff', borderColor: 'transparent' }}>
              {t('reset.confirm')}
            </button>
          </div>
        }
      >
        <p className="mc-detail-value">{t('reset.confirmBody', { count: userTaskCount })}</p>
      </Modal>
    </div>
  )
}
