'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { X, ChevronLeft, ChevronRight } from 'lucide-react'
import { placeCoachMark, type Rect } from '../../lib/placement'
import type { TourId, TourStep } from '../../types/tour'
import { HandoffChips } from './HandoffChips'

interface CoachMarkProps {
  tourId: TourId
  step: TourStep
  stepIndex: number
  totalSteps: number
  isLast: boolean
  anchorRect: Rect | null
  reducedMotion: boolean
  onNext: () => void
  onBack: () => void
  onSkip: () => void
}

const DEFAULT_CARD_SIZE = { width: 320, height: 168 }
const EMPTY_RECT: Rect = { x: 0, y: 0, width: 0, height: 0 }

/** Portalled, positioned via the pure placeCoachMark() math. NOT a modal:
 * aria-modal="false", no scroll-lock, no backdrop of its own — the app
 * underneath stays fully live and clickable (decision 4, hybrid advance).
 * z-[201], one above Spotlight's z-[200] so the card always sits over its
 * own cutout. */
export function CoachMark({
  tourId,
  step,
  stepIndex,
  totalSteps,
  isLast,
  anchorRect,
  reducedMotion,
  onNext,
  onBack,
  onSkip,
}: CoachMarkProps) {
  const t = useTranslations('guide')
  const cardRef = useRef<HTMLDivElement>(null)
  const [cardSize, setCardSize] = useState(DEFAULT_CARD_SIZE)

  useLayoutEffect(() => {
    const el = cardRef.current
    if (!el) return
    const measured = el.getBoundingClientRect()
    if (measured.width > 0 && measured.height > 0) {
      setCardSize({ width: measured.width, height: measured.height })
    }
    el.focus()
  }, [step.id])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') { onSkip(); return }
      if (e.key === 'ArrowRight') { onNext(); return }
      if (e.key === 'ArrowLeft') { onBack(); return }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onNext, onBack, onSkip])

  const viewport = { width: window.innerWidth, height: window.innerHeight }
  const usesAnchor = step.placement !== 'center' && anchorRect !== null
  const { x, y, side, arrowOffset } = placeCoachMark(
    usesAnchor ? anchorRect! : EMPTY_RECT,
    cardSize,
    viewport,
    usesAnchor ? step.placement : 'center',
  )

  const titleKey = `tours.${tourId}.steps.${step.id}.title`
  const bodyKey = `tours.${tourId}.steps.${step.id}.body`

  return createPortal(
    <div
      ref={cardRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="false"
      aria-labelledby="tour-coach-mark-title"
      className="fixed z-[201] w-[320px] max-w-[calc(100vw-24px)] rounded-xl border border-border bg-card p-4 shadow-elevation-lg outline-none"
      style={{
        left: x,
        top: y,
        transitionProperty: reducedMotion ? 'none' : 'left, top',
        transitionDuration: reducedMotion ? '0s' : 'var(--duration-normal)',
        transitionTimingFunction: 'var(--ease-out-expo)',
      }}
    >
      {side !== 'center' && (
        <span
          aria-hidden="true"
          className="absolute size-2.5 rotate-45 border border-border bg-card"
          style={
            side === 'top'
              ? { bottom: -6, left: arrowOffset - 5, borderTopColor: 'transparent', borderLeftColor: 'transparent' }
              : side === 'bottom'
                ? { top: -6, left: arrowOffset - 5, borderBottomColor: 'transparent', borderRightColor: 'transparent' }
                : side === 'left'
                  ? { right: -6, top: arrowOffset - 5, borderTopColor: 'transparent', borderLeftColor: 'transparent' }
                  : { left: -6, top: arrowOffset - 5, borderBottomColor: 'transparent', borderRightColor: 'transparent' }
          }
        />
      )}

      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-medium text-muted">
          {t('tour.progress', { current: stepIndex + 1, total: totalSteps })}
        </p>
        <button
          type="button"
          onClick={onSkip}
          aria-label={t('tour.closeAria')}
          className="icon-btn-ghost -mr-1 -mt-1 size-6 shrink-0"
        >
          <X size={13} />
        </button>
      </div>

      <h3 id="tour-coach-mark-title" className="mt-1.5 text-sm font-semibold text-foreground">
        {t(titleKey)}
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-muted">{t(bodyKey)}</p>

      {isLast && <HandoffChips tourId={tourId} onHandoff={onNext} />}

      <div className="mt-3 flex items-center justify-between gap-2">
        <button type="button" onClick={onSkip} className="text-[11px] font-medium text-muted hover:text-foreground/85">
          {t('tour.skip')}
        </button>
        <div className="flex items-center gap-1.5">
          {stepIndex > 0 && (
            <button type="button" onClick={onBack} className="btn-ghost inline-flex items-center gap-1 px-2.5 py-1.5 text-xs">
              <ChevronLeft size={13} aria-hidden="true" /> {t('tour.back')}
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
