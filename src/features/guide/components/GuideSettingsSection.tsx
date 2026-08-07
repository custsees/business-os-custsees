'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { LifeBuoy, Loader2 } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'
import { useAuth } from '@/hooks/useAuth'
import { useModules } from '@/shared/hooks/useModules'
import { JOURNEYS } from '../data/journeys'
import { localTourProgress } from '../lib/tour-progress'
import { useStartTour } from '../hooks/useStartTour'
import type { TourId } from '../types/tour'

/** Settings → General → "Guided tours" (guided-tour epic, PRP 04) — a
 * per-USER row, deliberately distinct from the per-INSTALLATION `guide`
 * module toggle in Settings → Módulos: one says "this installation ships
 * tours," this one says "show them to me." Two switches that look the same
 * and mean different things is exactly the confusion this epic exists to
 * reduce, so the copy says so explicitly (see i18n showToursHint). */
export function GuideSettingsSection() {
  const t = useTranslations('guide.settings')
  const tJourneys = useTranslations('guide.journeys')
  const tCommon = useTranslations('common')
  const toast = useToast()
  const { role } = useAuth()
  const { isEnabled, loading: modulesLoading } = useModules()
  const startTour = useStartTour()

  const [enabled, setEnabledState] = useState(true)
  const [prefsLoading, setPrefsLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<TourId | ''>('')
  const [confirmingReset, setConfirmingReset] = useState(false)

  useEffect(() => {
    let cancelled = false
    void localTourProgress.enabled().then((value) => {
      if (!cancelled) {
        setEnabledState(value)
        setPrefsLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (modulesLoading || !isEnabled('guide')) return null

  // Same eligibility a journey card on /guide itself would show — module
  // and role, not the per-user toggle: turning tours off only stops the
  // unprompted offer, it never makes a deliberate launch here fail.
  const replayable = JOURNEYS.filter(
    (j) => j.available && (j.requiresModule === null || isEnabled(j.requiresModule)) && (!j.requiresRole || j.requiresRole.includes(role)),
  )

  const handleToggle = async () => {
    setBusy(true)
    try {
      await localTourProgress.setEnabled(!enabled)
      setEnabledState(!enabled)
    } finally {
      setBusy(false)
    }
  }

  const handleReplay = () => {
    if (!selected) return
    // TourHost (mounted globally) picks up the new active tour and
    // navigates to its first step's route on its own — no need to
    // duplicate that logic here.
    startTour(selected)
  }

  const handleReset = async () => {
    setBusy(true)
    try {
      await localTourProgress.reset()
      toast.success(t('resetDone'))
    } finally {
      setBusy(false)
      setConfirmingReset(false)
    }
  }

  return (
    <section className="solid-card overflow-hidden p-5">
      <div className="flex items-center gap-2">
        <LifeBuoy size={16} className="text-muted" />
        <h2 className="text-sm font-semibold text-foreground/85">{t('title')}</h2>
      </div>
      <p className="text-xs text-muted/80 mt-1">{t('subtitle')}</p>

      <div className="mt-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs text-foreground/85">{t('showTours')}</p>
          <p className="text-[11px] text-muted/60 mt-0.5">{t('showToursHint')}</p>
        </div>
        <button
          onClick={() => void handleToggle()}
          disabled={busy || prefsLoading}
          role="switch"
          aria-checked={enabled}
          aria-label={t('showTours')}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${enabled ? 'bg-primary' : 'bg-card-hover'}`}
        >
          <span
            className={`absolute top-0.5 size-5 rounded-full bg-white transition-transform ${enabled ? 'translate-x-[22px]' : 'translate-x-0.5'}`}
          />
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="block">
          <span className="text-xs text-muted/80">{t('replay')}</span>
          {replayable.length === 0 ? (
            <p className="mt-1 text-[11px] text-muted/60">{t('noneAvailable')}</p>
          ) : (
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value as TourId | '')}
              className="mt-1 w-full bg-card border border-border rounded-lg px-2 py-1.5 text-sm text-foreground"
            >
              <option value="">{t('replayPlaceholder')}</option>
              {replayable.map((j) => (
                <option key={j.id} value={j.id}>
                  {tJourneys(`${j.id}.name`)}
                </option>
              ))}
            </select>
          )}
        </label>
        <button
          onClick={handleReplay}
          disabled={!selected}
          className="btn-secondary text-sm disabled:opacity-50"
        >
          {t('replayCta')}
        </button>
      </div>

      <div className="mt-4 pt-4 border-t border-border-subtle flex items-center justify-between gap-3">
        <p className="text-[11px] text-muted/70">{t('resetHint')}</p>
        <button onClick={() => setConfirmingReset(true)} className="btn-ghost text-xs shrink-0">
          {t('resetProgress')}
        </button>
      </div>

      <Modal
        open={confirmingReset}
        onClose={() => setConfirmingReset(false)}
        title={t('resetConfirmTitle')}
        footer={
          <>
            <button onClick={() => setConfirmingReset(false)} className="btn-ghost text-sm">
              {tCommon('cancel')}
            </button>
            <button
              onClick={() => void handleReset()}
              disabled={busy}
              className="btn-primary text-sm inline-flex items-center gap-1.5"
            >
              {busy && <Loader2 size={13} className="animate-spin" />}
              {t('resetProgress')}
            </button>
          </>
        }
      >
        <p className="text-sm text-foreground/80">{t('resetConfirmBody')}</p>
      </Modal>
    </section>
  )
}
