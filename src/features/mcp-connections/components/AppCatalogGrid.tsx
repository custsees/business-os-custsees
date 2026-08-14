'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { AlertTriangle, Construction } from 'lucide-react'
import { CatalogToolbar } from '@/features/deck/components/library/CatalogToolbar'
import { EmptyCatalog } from '@/features/deck/components/library/EmptyCatalog'
import { useToast } from '@/shared/components/toast'
import { useCapabilitiesParams } from '@/features/capabilities/hooks/useCapabilitiesParams'
import { useMcpCatalog } from '../hooks/useMcpCatalog'
import { AppCard } from './AppCard'

const CONNECT_ERROR_I18N_KEY = {
  forbidden: 'errorForbidden',
  state_mismatch: 'errorStateMismatch',
  access_denied: 'errorAccessDenied',
  generic: 'errorGeneric',
} as const satisfies Record<string, string>

// Composio's real catalog is ~1200 toolkits; the curated shortlist alone
// (src/lib/composio/curated.ts) is now ~100 — too many for one unpaginated
// grid. Paged client-side (the whole curated list is already in memory from
// one `/api/mcp/catalog` call), same page size on every screen width.
const PAGE_SIZE = 24

/**
 * The searchable, category-filtered Composio app grid — the MCP tab's
 * "App Catalog" sub-tab (`McpTab.tsx`). Real but inert only insofar as
 * `+ Connect` fully works (PRP 03); Dapta and other direct-connection
 * providers live in the sibling "MCP Servers" sub-tab
 * (`McpServersSection.tsx`), not here — Composio's catalog-entry shape
 * doesn't fit a single-workspace, direct-key connection like Dapta's.
 */
export function AppCatalogGrid() {
  const t = useTranslations('capabilities.mcp')
  const tConnect = useTranslations('capabilities.mcp.connectModal')
  const tLib = useTranslations('deck.library')
  const router = useRouter()
  const searchParams = useSearchParams()
  const toast = useToast()
  const { configured, toolkits, categories, loading, error, refresh } = useMcpCatalog()
  const { params, setParams } = useCapabilitiesParams('mcp')
  const [autoOpenActionsSlug, setAutoOpenActionsSlug] = useState<string | null>(null)

  const q = params.get('mq') ?? ''
  const cat = params.get('mcat')
  const connFilter = params.get('mconn')
  const pageParam = Number(params.get('mpage') ?? '1')
  const page = Number.isFinite(pageParam) && pageParam >= 1 ? Math.floor(pageParam) : 1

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
      if (connFilter === 'connected' && tk.connection?.state !== 'connected') return false
      if (cat && !tk.categories.includes(cat)) return false
      if (!needle) return true
      return `${tk.name} ${tk.description}`.toLowerCase().includes(needle)
    })
  }, [toolkits, q, cat, connFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const clampedPage = Math.min(page, totalPages)
  const paged = useMemo(
    () => filtered.slice((clampedPage - 1) * PAGE_SIZE, clampedPage * PAGE_SIZE),
    [filtered, clampedPage],
  )
  const goToPage = (next: number) => setParams({ mpage: next <= 1 ? null : String(next) })

  let composioSection: React.ReactNode
  if (loading) {
    composioSection = (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="deck-card deck-skeleton h-[120px]" />)}
      </div>
    )
  } else if (!configured) {
    composioSection = (
      <div className="deck-fade-in flex min-h-[240px] items-center justify-center">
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
  } else if (error) {
    composioSection = (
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
  } else {
    composioSection = (
      <div className="space-y-3">
        <CatalogToolbar
          search={q}
          onSearch={(v) => setParams({ mq: v || null, mpage: null })}
          count={filtered.length}
          groups={[
            {
              id: 'mconn',
              options: [{ id: 'connected', label: t('filterConnectedOnly') }],
              value: connFilter,
              onChange: (v) => setParams({ mconn: v, mpage: null }),
            },
            ...(categories.length > 0 ? [{
              id: 'mcat',
              options: categories.map((c) => ({ id: c, label: c })),
              value: cat,
              onChange: (v: string | null) => setParams({ mcat: v, mpage: null }),
            }] : []),
          ]}
        />
        {filtered.length === 0 ? (
          <EmptyCatalog message={tLib('noResults')} />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {paged.map((toolkit) => (
                <AppCard
                  key={toolkit.slug}
                  toolkit={toolkit}
                  onChanged={refresh}
                  autoOpenActions={toolkit.slug === autoOpenActionsSlug}
                  onAutoOpenHandled={() => setAutoOpenActionsSlug(null)}
                />
              ))}
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => goToPage(clampedPage - 1)}
                  disabled={clampedPage <= 1}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-card-hover text-muted border border-border hover:border-border-accent transition-colors disabled:opacity-40 disabled:pointer-events-none"
                >
                  {t('prevPage')}
                </button>
                <span className="text-[11px] text-muted">{t('pageIndicator', { page: clampedPage, total: totalPages })}</span>
                <button
                  type="button"
                  onClick={() => goToPage(clampedPage + 1)}
                  disabled={clampedPage >= totalPages}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-card-hover text-muted border border-border hover:border-border-accent transition-colors disabled:opacity-40 disabled:pointer-events-none"
                >
                  {t('nextPage')}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    )
  }

  return composioSection
}
