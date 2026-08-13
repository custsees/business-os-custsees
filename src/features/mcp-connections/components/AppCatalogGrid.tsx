'use client'

import { useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { AlertTriangle, Construction } from 'lucide-react'
import { CatalogToolbar } from '@/features/deck/components/library/CatalogToolbar'
import { EmptyCatalog } from '@/features/deck/components/library/EmptyCatalog'
import { useCapabilitiesParams } from '@/features/capabilities/hooks/useCapabilitiesParams'
import { useComposioCatalog } from '../hooks/useComposioCatalog'
import { AppCard } from './AppCard'

/**
 * The searchable, category-filtered app grid (PRP 02). Real but inert: every
 * app shows its true state, nothing is connectable yet — that's PRP 03.
 */
export function AppCatalogGrid() {
  const t = useTranslations('capabilities.mcp')
  const tLib = useTranslations('deck.library')
  const router = useRouter()
  const { configured, toolkits, categories, loading, error, refresh } = useComposioCatalog()
  const { params, setParams } = useCapabilitiesParams('mcp')

  const q = params.get('mq') ?? ''
  const cat = params.get('mcat')

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return toolkits.filter((tk) => {
      if (cat && !tk.categories.includes(cat)) return false
      if (!needle) return true
      return `${tk.name} ${tk.description}`.toLowerCase().includes(needle)
    })
  }, [toolkits, q, cat])

  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="deck-card deck-skeleton h-[120px]" />)}
      </div>
    )
  }

  if (!configured) {
    return (
      <div className="deck-fade-in flex h-full min-h-[300px] items-center justify-center">
        <div className="deck-card flex max-w-md flex-col items-center gap-3 px-8 py-10 text-center">
          <Construction className="size-8 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold">{t('unconfiguredTitle')}</h2>
          <p className="text-xs text-muted">{t('unconfiguredBody')}</p>
          <button
            type="button"
            onClick={() => router.push('/capabilities?tab=credentials')}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-card-hover text-muted border border-border hover:border-border-accent transition-colors"
          >
            {t('goToCredentials')}
          </button>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="deck-fade-in flex min-h-[240px] items-center justify-center">
        <div className="deck-card flex max-w-md flex-col items-center gap-3 px-8 py-10 text-center">
          <AlertTriangle className="size-7 text-warning" aria-hidden="true" />
          <p className="text-xs text-muted">{t('errorBody')}</p>
          <button
            type="button"
            onClick={refresh}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-card-hover text-muted border border-border hover:border-border-accent transition-colors"
          >
            {t('retry')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <CatalogToolbar
        search={q}
        onSearch={(v) => setParams({ mq: v || null })}
        count={filtered.length}
        groups={categories.length > 0 ? [
          {
            id: 'mcat',
            options: categories.map((c) => ({ id: c, label: c })),
            value: cat,
            onChange: (v) => setParams({ mcat: v }),
          },
        ] : []}
      />
      {filtered.length === 0 ? (
        <EmptyCatalog message={tLib('noResults')} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((toolkit) => <AppCard key={toolkit.slug} toolkit={toolkit} />)}
        </div>
      )}
    </div>
  )
}
