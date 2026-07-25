'use client'

import { useLocale, useTranslations } from 'next-intl'
import { Bot, Zap, Clock3, MessagesSquare, type LucideIcon } from 'lucide-react'
import { compactNumber } from '../../lib/format'
import type { DeckOverview } from '../../types'

interface Stat {
  key: 'agents' | 'skills' | 'crons' | 'sessions'
  icon: LucideIcon
  value: number
}

// KPIs de arriba: cuántos agentes/skills/crons/sesiones posee la instalación.
export function StatStrip({ overview }: { overview: DeckOverview }) {
  const t = useTranslations('deck.home')
  const locale = useLocale()
  const inv = overview.inventory
  const stats: Stat[] = [
    { key: 'agents', icon: Bot, value: inv?.agents.length ?? 0 },
    { key: 'skills', icon: Zap, value: inv?.skills.length ?? 0 },
    { key: 'crons', icon: Clock3, value: inv?.crons.length ?? 0 },
    { key: 'sessions', icon: MessagesSquare, value: inv?.sessions.length ?? 0 },
  ]
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:gap-3">
      {stats.map(({ key, icon: Icon, value }, i) => (
        <div key={key} className="deck-card deck-fade-in flex items-center gap-3 px-4 py-3" style={{ animationDelay: `${i * 60}ms` }}>
          <div className="deck-stat-icon">
            <Icon className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="deck-stat-value">{compactNumber(value, locale)}</div>
            <div className="truncate text-[11px] text-muted">{t(`stats.${key}`)}</div>
          </div>
        </div>
      ))}
    </div>
  )
}
