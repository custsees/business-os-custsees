'use client'

import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { X, ChevronRight } from 'lucide-react'
import type { TourId, TourStep } from '../../types/tour'
import { HandoffChips } from './HandoffChips'

interface TourCardStackProps {
  tourId: TourId
  step: TourStep
  stepIndex: number
  totalSteps: number
  isLast: boolean
  onNext: () => void
  onBack: () => void
  onSkip: () => void
}

/** Mobile fallback (decision 8): no spotlight, no anchoring — same content
 * model, different renderer. A step's `route` is still honored, so the
 * user lands on the right surface; they simply aren't told which pixel to
 * look at. dashboard-shell.tsx already carries ~150 lines of
 * visual-viewport keyboard choreography and the sidebar is a
 * `-translate-x-full` fixed overlay; anchored measurement fights both, so
 * this sidesteps the problem entirely rather than fighting it. Not a
 * modal, same as CoachMark — no scroll-lock, the page stays live under it. */
export function TourCardStack({ tourId, step, stepIndex, totalSteps, isLast, onNext, onBack, onSkip }: TourCardStackProps) {
  const t = useTranslations('guide')

  const titleKey = `tours.${tourId}.steps.${step.id}.title`
  const bodyKey = `tours.${tourId}.steps.${step.id}.body`

  return createPortal(
    <div
      role="dialog"
      aria-modal="false"
      className="fixed inset-x-0 bottom-0 z-[201] rounded-t-2xl border-t border-border bg-card p-4 shadow-elevation-lg motion-safe:animate-[fadeIn_0.2s_var(--ease-out-expo)]"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-medium text-muted">
          {t('tour.progress', { current: stepIndex + 1, total: totalSteps })}
        </p>
        <button
          type="button"
          onClick={onSkip}
          aria-label={t('tour.closeAria')}
          className="icon-btn-ghost -mr-1 -mt-1 size-7 shrink-0"
        >
          <X size={14} />
        </button>
      </div>

      <h3 className="mt-1.5 text-sm font-semibold text-foreground">{t(titleKey)}</h3>
      <p className="mt-1 text-xs leading-relaxed text-muted">{t(bodyKey)}</p>

      {isLast && <HandoffChips tourId={tourId} onHandoff={onNext} />}

      <div className="mt-3 flex items-center justify-between gap-2">
        <button type="button" onClick={onSkip} className="text-[11px] font-medium text-muted hover:text-foreground/85">
          {t('tour.skip')}
        </button>
        <div className="flex items-center gap-1.5">
          {stepIndex > 0 && (
            <button type="button" onClick={onBack} className="btn-ghost px-2.5 py-1.5 text-xs">
              {t('tour.back')}
            </button>
          )}
          <button type="button" onClick={onNext} className="btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs">
            {isLast ? t('tour.finish') : t('tour.next')}
            {!isLast && <ChevronRight size={13} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
