'use client'

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { GUIDE_TABS, DEFAULT_GUIDE_TAB, type GuideTabId } from '../types'
import { ConceptsView } from './ConceptsView'
import { GlossaryView } from './GlossaryView'

const TAB_SET = new Set<string>(GUIDE_TABS)

/**
 * `/guide` shell (guide-glossary epic, PRP 01) — same `?tab=` pattern as
 * `CapabilitiesShell`/`FinancesShell`: the active tab lives in the URL, an
 * unknown value falls back to the default rather than rendering blank.
 *
 * The tab nav only renders once `GUIDE_TABS` has more than one entry —
 * with today's single `concepts` tab this is a no-op wrapper around the
 * exact page that existed before this PRP. PRP 02 adds `glossary` and the
 * nav appears for the first time.
 */
export function GuideShell() {
  const t = useTranslations('guide')
  const router = useRouter()
  const searchParams = useSearchParams()

  const rawTab = searchParams.get('tab') ?? DEFAULT_GUIDE_TAB
  const tab: GuideTabId = TAB_SET.has(rawTab) ? (rawTab as GuideTabId) : DEFAULT_GUIDE_TAB

  const navigate = useCallback(
    (next: GuideTabId) => {
      router.replace(next === DEFAULT_GUIDE_TAB ? '/guide' : `/guide?tab=${next}`, { scroll: false })
    },
    [router],
  )

  return (
    <div className="h-full overflow-y-auto scrollbar-thin scrollbar-thumb-border/80 scrollbar-track-transparent">
      <div className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-8">
        <header>
          <h1 className="text-lg font-semibold tracking-[-0.01em] text-foreground">{t('title')}</h1>
          <p className="mt-1 text-sm text-muted">{t('subtitle')}</p>
        </header>

        {GUIDE_TABS.length > 1 && (
          <nav aria-label={t('tabsLabel')} className="mt-4 flex flex-wrap gap-1 border-b border-border-subtle pb-2">
            {GUIDE_TABS.map((id) => {
              const isActive = tab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigate(id)}
                  className={`nav-item w-auto shrink-0 whitespace-nowrap text-sm md:text-xs ${isActive ? 'nav-item-active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {t(`tabs.${id}`)}
                </button>
              )
            })}
          </nav>
        )}

        {tab === 'concepts' && <ConceptsView />}
        {tab === 'glossary' && <GlossaryView />}
      </div>
    </div>
  )
}
