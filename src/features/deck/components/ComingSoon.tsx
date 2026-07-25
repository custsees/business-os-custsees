'use client'

import { useTranslations } from 'next-intl'
import { Construction } from 'lucide-react'
import type { DeckViewId } from '../types'

// Placeholder de las vistas que llegan en fases posteriores del epic — la
// navegación completa existe desde el día uno (PRP-02), el contenido llega por PRP.
const PRP_BY_VIEW: Partial<Record<DeckViewId, string>> = {
  skills: '03',
  agents: '03',
  crons: '03',
  map: '04',
  projects: '05',
  sessions: '05',
  timeline: '05',
  recall: '06',
}

export function ComingSoon({ view }: { view: DeckViewId }) {
  const t = useTranslations('deck')
  return (
    <div className="deck-fade-in flex h-full min-h-[300px] items-center justify-center">
      <div className="deck-card flex max-w-md flex-col items-center gap-3 px-8 py-10 text-center">
        <Construction className="size-8 text-primary" aria-hidden="true" />
        <h2 className="text-sm font-semibold">{t(`nav.${view}`)}</h2>
        <p className="text-xs text-muted">
          {t('comingSoon', { prp: PRP_BY_VIEW[view] ?? '03' })}
        </p>
      </div>
    </div>
  )
}
