'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type { ConceptId } from '../data/concepts'
import { ConceptMap } from './ConceptMap'
import { DefinitionPanel } from './DefinitionPanel'
import { JourneyGrid } from './JourneyGrid'
import { useStartTour } from '../hooks/useStartTour'

/** /guide's landing page (guided-tour epic, PRP 01). Standalone-valuable on
 * its own — zero tour machinery lives here, that's PRP 02 onward. Two
 * halves: an interactive concept map teaching the product's vocabulary, and
 * a grid of journey cards (inert until PRP 03/05 wire real tours). */
export function GuidePage() {
  const t = useTranslations('guide')
  const [selected, setSelected] = useState<ConceptId | null>(null)
  const startTour = useStartTour()

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-8">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-[-0.01em] text-foreground">{t('title')}</h1>
          <p className="mt-1 text-sm text-muted">{t('subtitle')}</p>
        </div>
        {/* Dev-only scaffolding (guided-tour epic, PRP 02) so the tour
            engine is reachable before PRP 04 builds ?tour=__smoke — delete
            this button (and __smoke itself) once PRP 04/05 land. */}
        {process.env.NODE_ENV !== 'production' && (
          <button
            type="button"
            onClick={() => startTour('__smoke')}
            className="btn-ghost shrink-0 text-[11px]"
          >
            {t('debug.startSmokeTour')}
          </button>
        )}
      </header>

      <section className="mt-6">
        <h2 className="text-sm font-semibold text-foreground">{t('conceptMap.title')}</h2>
        <p className="mt-1 text-xs text-muted">{t('conceptMap.subtitle')}</p>
        <p className="mt-1 text-[11px] text-muted/70">{t('conceptMap.hint')}</p>

        <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_320px]">
          <ConceptMap
            selected={selected}
            onSelect={(id) => setSelected((current) => (current === id ? null : id))}
          />
          <div>
            {selected ? (
              <DefinitionPanel id={selected} onClose={() => setSelected(null)} />
            ) : (
              <div className="hidden h-full items-center justify-center rounded-xl border border-dashed border-border-subtle p-6 text-center text-xs text-muted lg:flex">
                {t('conceptMap.hint')}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mt-8">
        <JourneyGrid />
      </div>
    </div>
  )
}
