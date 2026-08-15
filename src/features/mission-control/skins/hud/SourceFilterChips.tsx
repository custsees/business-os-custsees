'use client'

import { useTranslations } from 'next-intl'
import type { FixtureSource } from '../../types'
import { useSourceFilter } from '../../hooks/useSourceFilter'

const SOURCES: readonly FixtureSource[] = ['slack', 'gmail', 'calendar', 'manual']

/** Filters for Slack / Gmail / Calendar / Manual (mission-control epic,
 * PRP 03 §3). Same `deck-chip-btn` visual language `CatalogToolbar` uses
 * elsewhere in the app, without pulling in its search input — this page
 * doesn't need free-text search over five fixture files. */
export function SourceFilterChips() {
  const t = useTranslations('missionControl.filters')
  const { source, setSource } = useSourceFilter()

  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t('label')}>
      <button
        type="button"
        onClick={() => setSource(null)}
        className={`deck-chip-btn ${source === null ? 'deck-chip-btn-active' : ''}`}
      >
        {t('all')}
      </button>
      {SOURCES.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => setSource(source === id ? null : id)}
          className={`deck-chip-btn ${source === id ? 'deck-chip-btn-active' : ''}`}
        >
          {t(id)}
        </button>
      ))}
    </div>
  )
}
