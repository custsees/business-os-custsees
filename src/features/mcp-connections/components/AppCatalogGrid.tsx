'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { AlertTriangle, Construction } from 'lucide-react'
import { CatalogToolbar } from '@/features/deck/components/library/CatalogToolbar'
import { EmptyCatalog } from '@/features/deck/components/library/EmptyCatalog'
import { useToast } from '@/shared/components/toast'
import { useCapabilitiesParams } from '@/features/capabilities/hooks/useCapabilitiesParams'
import { useComposioCatalog } from '../hooks/useComposioCatalog'
import { AppCard } from './AppCard'

const CONNECT_ERROR_I18N_KEY = {
  forbidden: 'errorForbidden',
  state_mismatch: 'errorStateMismatch',
  access_denied: 'errorAccessDenied',
  generic: 'errorGeneric',
} as const satisfies Record<string, string>

/**
 * The searchable, category-filtered app grid (PRP 02). Real but inert: every
 * app shows its true state, nothing is connectable yet — that's PRP 03.
 */
export function AppCatalogGrid() {
  const t = useTranslations('capabilities.mcp')
  const tConnect = useTranslations('capabilities.mcp.connectModal')
  const tLib = useTranslations('deck.library')
  const router = useRouter()
  const searchParams = useSearchParams()
  const toast = useToast()
  const { configured, toolkits, categories, loading, error, refresh } = useComposioCatalog()
  const { params, setParams } = useCapabilitiesParams('mcp')
  const [autoOpenActionsSlug, setAutoOpenActionsSlug] = useState<string | null>(null)

  const q = params.get('mq') ?? ''
  const cat = params.get('mcat')

  // Return round-trip from PRP 03's connect flow
  // (POST /connections → hosted auth → GET .../callback → back here with
  // ?appConnected=<slug> or ?appError=<reason>). Mirrors
  // IntegrationsTab's GoogleCalendarCard/ActionSetupFlow handling: toast,
  // refresh so the card shows its real new state, strip the params so a
  // reload doesn't re-fire the toast. PRP 04 adds one more step on success:
  // the action-selection modal is "opened automatically on a successful
  // connect" (that PRP's own design) — autoOpenActionsSlug hands that one
  // card a one-shot signal to open it itself.
  useEffect(() => {
    const connectedSlug = searchParams.get('appConnected')
    const errorKey = searchParams.get('appError')
    if (!connectedSlug && !errorKey) return

    if (connectedSlug) {
      toast.success(tConnect('connectedToast', { name: connectedSlug }))
      setAutoOpenActionsSlug(connectedSlug)
    } else if (errorKey) {
      const i18nKey = CONNECT_ERROR_I18N_KEY[errorKey as keyof typeof CONNECT_ERROR_I18N_KEY] ?? CONNECT_ERROR_I18N_KEY.generic
      toast.error(tConnect(i18nKey))
    }
    refresh()
    router.replace('/capabilities?tab=mcp', { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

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
          {filtered.map((toolkit) => (
            <AppCard
              key={toolkit.slug}
              toolkit={toolkit}
              onChanged={refresh}
              autoOpenActions={toolkit.slug === autoOpenActionsSlug}
              onAutoOpenHandled={() => setAutoOpenActionsSlug(null)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
