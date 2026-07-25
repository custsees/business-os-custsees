'use client'

import { useTranslations } from 'next-intl'
import { Flame, Trophy } from 'lucide-react'
import type { DeckActivityDay, DeckStreak } from '../../types'

/**
 * Racha de días consecutivos con actividad humana + mini-tira de los últimos
 * 14 días (llenos/vacíos) para que el número tenga contexto visual.
 */
export function StreakCard({ streak, activity }: { streak: DeckStreak; activity: DeckActivityDay[] }) {
  const t = useTranslations('deck.home')
  const last14 = activity.slice(-14)
  return (
    <section className="deck-card deck-fade-in flex flex-col p-4" aria-label={t('streakTitle')}>
      <h2 className="deck-card-title mb-2">{t('streakTitle')}</h2>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-2">
        <div className="deck-streak-flame">
          <Flame className="size-7" aria-hidden="true" />
        </div>
        <div className="deck-stat-value text-3xl">{t('streakDays', { days: streak.current })}</div>
        <div className="flex items-center gap-1 text-[11px] text-muted">
          <Trophy className="size-3" aria-hidden="true" />
          {t('streakBest', { days: streak.best })}
        </div>
      </div>
      <div className="mt-2 flex justify-center gap-1" aria-hidden="true">
        {last14.map((d) => {
          const active = d.conversations > 0 || d.tasksCompleted > 0
          return <span key={d.date} className={`deck-streak-dot ${active ? 'deck-streak-dot-on' : ''}`} title={d.date} />
        })}
      </div>
      <p className="mt-2 text-center text-[10px] text-muted">{t('streakHint')}</p>
    </section>
  )
}
