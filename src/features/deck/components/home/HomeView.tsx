'use client'

import { useTranslations } from 'next-intl'
import { RotateCw } from 'lucide-react'
import type { DeckOverview } from '../../types'
import { StatStrip } from './StatStrip'
import { UsageStrip } from './UsageStrip'
import { ActivityChart } from './ActivityChart'
import { StreakCard } from './StreakCard'
import { CategoryUsage } from './CategoryUsage'
import { TopSkills } from './TopSkills'

interface HomeViewProps {
  overview: DeckOverview | null
  loading: boolean
  error: string | null
  onRetry: () => void
}

export function HomeView({ overview, loading, error, onRetry }: HomeViewProps) {
  const t = useTranslations('deck.home')

  if (!overview) {
    if (loading) {
      // Skeleton con la misma geometría que el layout real (sin brincos al cargar).
      return (
        <div className="flex flex-col gap-3 md:gap-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="deck-card deck-skeleton h-[64px]" />
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-3 md:gap-4">
            <div className="deck-card deck-skeleton h-[260px] md:col-span-2" />
            <div className="deck-card deck-skeleton h-[260px]" />
          </div>
          <div className="grid gap-3 md:grid-cols-2 md:gap-4">
            <div className="deck-card deck-skeleton h-[240px]" />
            <div className="deck-card deck-skeleton h-[240px]" />
          </div>
        </div>
      )
    }
    return (
      <div className="flex h-full min-h-[300px] items-center justify-center">
        <div className="deck-card flex max-w-md flex-col items-center gap-3 px-8 py-10 text-center">
          <p className="text-xs text-muted">{error ? t('loadError', { error }) : t('loadEmpty')}</p>
          <button type="button" onClick={onRetry} className="deck-chip-btn deck-chip-btn-active">
            <RotateCw className="size-3.5" />
            {t('retry')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 md:gap-4">
      <StatStrip overview={overview} />
      <UsageStrip />
      <div className="grid gap-3 md:grid-cols-3 md:gap-4">
        <div className="min-w-0 md:col-span-2">
          <ActivityChart activity={overview.activity} />
        </div>
        <StreakCard streak={overview.streak} activity={overview.activity} />
      </div>
      <div className="grid gap-3 md:grid-cols-2 md:gap-4">
        <CategoryUsage overview={overview} />
        <TopSkills skills={overview.inventory?.skills ?? []} />
      </div>
    </div>
  )
}
