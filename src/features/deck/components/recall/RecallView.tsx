'use client'

import { useTranslations } from 'next-intl'
import { Search, Sparkles } from 'lucide-react'
import { useDeckParams } from '../../hooks/useDeckParams'
import { KeywordSearch } from './KeywordSearch'
import { AskPanel } from './AskPanel'

type RecallMode = 'keyword' | 'ask'

export function RecallView() {
  const t = useTranslations('deck.recall')
  const { params, setParams } = useDeckParams()
  const mode: RecallMode = params.get('mode') === 'ask' ? 'ask' : 'keyword'

  return (
    <div className="deck-fade-in flex flex-col gap-3">
      <div className="flex gap-1" role="group" aria-label={t('modeLabel')}>
        <button
          type="button"
          onClick={() => setParams({ mode: null })}
          className={`deck-chip-btn ${mode === 'keyword' ? 'deck-chip-btn-active' : ''}`}
        >
          <Search className="size-3.5" aria-hidden="true" />
          {t('modeKeyword')}
        </button>
        <button
          type="button"
          onClick={() => setParams({ mode: 'ask' })}
          className={`deck-chip-btn ${mode === 'ask' ? 'deck-chip-btn-active' : ''}`}
        >
          <Sparkles className="size-3.5" aria-hidden="true" />
          {t('modeAsk')}
        </button>
      </div>
      {mode === 'keyword' ? <KeywordSearch /> : <AskPanel />}
    </div>
  )
}
