'use client'

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { GLOSSARY_TERMS, type GlossaryCategory } from '../data/glossary'
import { useGlossaryParams } from '../hooks/useGlossaryParams'
import { CatalogToolbar } from '@/features/deck/components/library/CatalogToolbar'
import { EmptyCatalog } from '@/features/deck/components/library/EmptyCatalog'

const CATEGORIES: readonly GlossaryCategory[] = ['models', 'tools', 'platforms', 'jargon']

/** The searchable, category-filtered half of the Glossary tab
 * (guide-glossary epic, PRP 03). Reuses Deck's `CatalogToolbar`/
 * `EmptyCatalog` the same way `AgentsTab` already does cross-feature —
 * search/"All"/result-count copy comes from `deck.library`, which is
 * generic UI chrome, not deck-specific content. */
export function GlossaryTermsCatalog() {
  const t = useTranslations('guide.glossary')
  const tLib = useTranslations('deck.library')
  const { params, setParams } = useGlossaryParams()

  const q = params.get('q') ?? ''
  const cat = params.get('cat')

  const categoryOptions = useMemo(
    () => CATEGORIES.map((id) => ({ id, label: t(`categories.${id}`) })),
    [t],
  )

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return GLOSSARY_TERMS.filter((term) => {
      if (cat && term.category !== cat) return false
      if (!needle) return true
      const name = t(`terms.${term.id}.name`).toLowerCase()
      const body = t(`terms.${term.id}.body`).toLowerCase()
      return name.includes(needle) || body.includes(needle)
    })
  }, [q, cat, t])

  return (
    <section>
      <h2 className="text-sm font-semibold text-foreground">{t('termsTitle')}</h2>

      <div className="mt-3">
        <CatalogToolbar
          search={q}
          onSearch={(v) => setParams({ q: v })}
          count={filtered.length}
          groups={[
            {
              id: 'cat',
              options: categoryOptions,
              value: cat,
              onChange: (v) => setParams({ cat: v }),
            },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyCatalog message={tLib('noResults')} />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((term) => (
            <article key={term.id} className="rounded-xl border border-border-subtle bg-card/40 p-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-xs font-semibold text-foreground">{t(`terms.${term.id}.name`)}</h3>
                <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] text-primary">
                  {t(`categories.${term.category}`)}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{t(`terms.${term.id}.body`)}</p>
            </article>
          ))}
        </div>
      )}

      <p className="mt-4 text-xs text-muted">{t('footer')}</p>
    </section>
  )
}
