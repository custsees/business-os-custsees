'use client'

import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import type { FixtureSource } from '../../types'
import { useSourceFilter } from '../../hooks/useSourceFilter'
import { HUD_SOURCE_HUE } from './colors'

const SOURCES: readonly FixtureSource[] = ['slack', 'gmail', 'calendar', 'manual']

export function SourceFilterChips() {
  const t = useTranslations('missionControl.filters')
  const { source, setSource } = useSourceFilter()

  return (
    <div className="mc-chips" role="group" aria-label={t('label')}>
      <button
        type="button"
        onClick={() => setSource(null)}
        className={`mc-chip ${source === null ? 'mc-active' : ''}`}
        style={{ '--mc-chip-rgb': 'var(--primary-rgb)' } as CSSProperties}
      >
        {t('all')}
      </button>
      {SOURCES.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => setSource(source === id ? null : id)}
          className={`mc-chip ${source === id ? 'mc-active' : ''}`}
          style={{ '--mc-chip-rgb': HUD_SOURCE_HUE[id] } as CSSProperties}
        >
          <span className="mc-dot" style={{ background: `rgb(${HUD_SOURCE_HUE[id]})` }} aria-hidden="true" />
          {t(id)}
        </button>
      ))}
    </div>
  )
}
