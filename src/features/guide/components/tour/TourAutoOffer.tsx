'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { X } from 'lucide-react'
import { useModules } from '@/shared/hooks/useModules'
import { useIsMobile } from '@/shared/hooks/useMediaQuery'
import { useTourStore } from '../../stores/tour-store'
import { useStartTour } from '../../hooks/useStartTour'
import { localTourProgress } from '../../lib/tour-progress'
import { shouldOfferTour } from '../../lib/auto-start'
import type { TourId } from '../../types/tour'

const DISMISS_KEY = 'mc_tourOfferDismissed'

// The one journey with no module prerequisite. `autonomy` is off on every
// fresh install (src/lib/modules.ts's DEFAULTS) — offering the flagship
// automate-a-job tour here would refuse to start (zero visible steps,
// useStartTour's own toast) on exactly the unconfigured install this
// first-run offer targets.
const OFFERED_TOUR_ID: TourId = 'talk-to-your-agent'

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

function writeDismissed(): void {
  try {
    localStorage.setItem(DISMISS_KEY, '1')
  } catch {
    /* Safari private mode */
  }
}

/** The first-run auto-*offer* (decision 6, softened per PRP 04 §5) — a
 * small dismissible prompt, never an unprompted overlay. Mounted once in
 * dashboard-shell.tsx alongside <TourHost/>. Positioned bottom-right: the
 * PRP text said "above RuntimeStatusPill," written on the assumption that
 * pill sits bottom-right — verified it's actually fixed top-right
 * (RuntimeStatusPill.tsx), so there's no real collision to design around. */
export function TourAutoOffer() {
  const t = useTranslations('guide.autoStart')
  const pathname = usePathname()
  const isMobile = useIsMobile()
  const { isEnabled, moduleState } = useModules()
  const activeTour = useTourStore((s) => s.activeTour)
  const startTour = useStartTour()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (activeTour) {
      setVisible(false)
      return
    }
    let cancelled = false
    async function check() {
      const [completed, toursEnabledForUser] = await Promise.all([
        localTourProgress.completed(),
        localTourProgress.enabled(),
      ])
      if (cancelled) return
      const guideModule = moduleState('guide')
      const offer = shouldOfferTour({
        moduleEnabled: isEnabled('guide') && guideModule?.settings.autoStart !== false,
        toursEnabledForUser,
        hasCompletedAny: completed.length > 0,
        hasDismissed: readDismissed(),
        isMobile,
        pathname: pathname ?? '',
      })
      setVisible(offer)
    }
    void check()
    return () => {
      cancelled = true
    }
  }, [activeTour, isEnabled, moduleState, isMobile, pathname])

  if (!visible) return null

  const dismiss = () => {
    writeDismissed()
    setVisible(false)
  }

  return (
    <div
      className="fixed bottom-4 right-4 z-40 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-border bg-card p-3.5 shadow-elevation-lg motion-safe:animate-[fadeIn_0.2s_var(--ease-out-expo)]"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">{t('title')}</p>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t('dismiss')}
          className="icon-btn-ghost -mr-1 -mt-1 size-6 shrink-0"
        >
          <X size={13} />
        </button>
      </div>
      <p className="mt-1 text-xs text-muted">{t('body')}</p>
      <div className="mt-2.5 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setVisible(false)
            startTour(OFFERED_TOUR_ID)
          }}
          className="btn-primary px-2.5 py-1.5 text-xs"
        >
          {t('start')}
        </button>
        <button type="button" onClick={dismiss} className="text-xs font-medium text-muted hover:text-foreground/85">
          {t('dismiss')}
        </button>
      </div>
    </div>
  )
}
