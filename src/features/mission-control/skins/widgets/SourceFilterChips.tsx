'use client'

import { useTranslations } from 'next-intl'
import type { FixtureSource } from '../../types'
import { useSourceFilter } from '../../hooks/useSourceFilter'
import { WIDGETS_SOURCE_HUE } from './colors'

const SOURCES: readonly FixtureSource[] = ['slack', 'gmail', 'calendar', 'manual']

export function SourceFilterChips() {
  const t = useTranslations('missionControl.filters')
  const { source, setSource } = useSourceFilter()

  return (
    <div className="mc-segmented" role="group" aria-label={t('label')}>
      <button
        type="button"
        onClick={() => setSource(null)}
        className={`mc-seg ${source === null ? 'mc-active' : ''}`}
      >
        {t('all')}
      </button>
      {SOURCES.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => setSource(source === id ? null : id)}
          className={`mc-seg ${source === id ? 'mc-active' : ''}`}
        >
          <span className="mc-seg-dot" style={{ background: WIDGETS_SOURCE_HUE[id] }} aria-hidden="true" />
          {t(id)}
        </button>
      ))}
    </div>
  )
}
