'use client'

import { useTranslations } from 'next-intl'
import { useAskAgent } from '@/shared/hooks/useAskAgent'
import { HANDOFF_DRAFT_KEYS } from '../../data/tours'
import type { TourId } from '../../types/tour'

interface HandoffChipsProps {
  tourId: TourId
  /** Called after the draft is handed off — the caller wires this to
   * whatever ends the tour as 'completed' (decision 10: every journey ends
   * with a handoff, never an orphaned coach mark floating over /chat). */
  onHandoff: () => void
}

/** The CTA every journey's last step renders (decision 10) — clicking
 * prefills the chat composer with a real draft and ends the tour. Shared
 * between CoachMark (desktop) and TourCardStack (mobile) so the handoff
 * behavior can't drift between the two renderers. Renders nothing for a
 * tour with no registered drafts (HANDOFF_DRAFT_KEYS), which is every tour
 * except the two PRP 03 ships. */
export function HandoffChips({ tourId, onHandoff }: HandoffChipsProps) {
  const t = useTranslations('guide')
  const askAgent = useAskAgent()
  const keys = HANDOFF_DRAFT_KEYS[tourId] ?? []

  if (keys.length === 0) return null

  return (
    <div className="mt-3 flex flex-col gap-1.5 border-t border-border-subtle pt-3">
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted/70">{t('tour.handoffCta')}</p>
      {keys.map((key) => {
        const draft = t(`tours.${tourId}.handoff.${key}`)
        return (
          <button
            key={key}
            type="button"
            onClick={() => {
              onHandoff()
              askAgent(draft)
            }}
            className="rounded-lg border border-border-subtle bg-card-hover/60 px-2.5 py-1.5 text-left text-xs text-foreground/85 transition-colors hover:border-primary/40 hover:bg-card-hover"
          >
            {draft}
          </button>
        )
      })}
    </div>
  )
}
