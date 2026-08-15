'use client'

import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import type { FixtureSource } from '../../types'
import { useSourceFilter } from '../../hooks/useSourceFilter'
import { PAPER_SOURCE_EDGE } from './colors'

const SOURCES: readonly FixtureSource[] = ['slack', 'gmail', 'calendar', 'manual']

export function SourceFilterChips() {
  const t = useTranslations('missionControl.filters')
  const { source, setSource } = useSourceFilter()

  return (
    <div className="mc-filters" role="group" aria-label={t('label')}>
      <button
        type="button"
        onClick={() => setSource(null)}
        className={`mc-fchip ${source === null ? 'mc-active' : ''}`}
        style={{ '--mc-edge': 'var(--mc-neutral)' } as CSSProperties}
      >
        {t('all')}
      </button>
      {SOURCES.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => setSource(source === id ? null : id)}
          className={`mc-fchip ${source === id ? 'mc-active' : ''}`}
          style={{ '--mc-edge': PAPER_SOURCE_EDGE[id] } as CSSProperties}
        >
          <span className="mc-fchip-swatch" aria-hidden="true" />
          {t(id)}
        </button>
      ))}
    </div>
  )
}
