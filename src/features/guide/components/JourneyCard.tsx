'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Lock } from 'lucide-react'
import type { JourneyDef } from '../data/journeys'

interface JourneyCardProps {
  journey: JourneyDef
  moduleEnabled: boolean
  /** ModulesSection (Settings → Espacio de trabajo) is owner-only, not
   * owner+admin — verified against settings/page.tsx directly rather than
   * assumed, since only owner can actually use the link this gates. */
  canLinkSettings: boolean
}

/** In this PRP every journey is `available: false` (PRP 03/05 flip them).
 * Deliberately NOT a <button> and has no click handler — an inert card is
 * honest, a dead button is not. */
export function JourneyCard({ journey, moduleEnabled, canLinkSettings }: JourneyCardProps) {
  const t = useTranslations('guide.journeys')
  const locked = !moduleEnabled

  return (
    <article
      className={`rounded-xl border border-border-subtle bg-card p-4 ${locked ? 'opacity-70' : ''}`}
      aria-label={t(`${journey.id}.name`)}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-medium text-foreground/90">{t(`${journey.id}.name`)}</h3>
        {locked && <Lock size={14} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />}
      </div>
      <p className="mt-1 text-xs text-muted">{t(`${journey.id}.summary`)}</p>
      <p className="mt-2 text-[11px] text-muted/70">{t(`${journey.id}.duration`)}</p>

      {locked ? (
        <p className="mt-3 text-[11px] text-warning">
          {t('lockedHint')}
          {canLinkSettings && (
            <>
              {' '}
              <Link href="/settings?view=workspace" className="font-medium text-primary hover:underline">
                {t('lockedCta')}
              </Link>
            </>
          )}
        </p>
      ) : (
        <span className="mt-3 inline-block rounded-md bg-card-hover px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-muted">
          {t('soon')}
        </span>
      )}
    </article>
  )
}
