'use client'

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import {
  Wallet, RefreshCw, LayoutDashboard, ArrowLeftRight, FileText, Landmark,
  CalendarCheck, CalendarClock, type LucideIcon,
} from 'lucide-react'
import { useModules } from '@/shared/hooks/useModules'
import { useAuth } from '@/hooks/useAuth'
import { useFinances } from '../hooks/useFinances'
import { secondaryCurrencyFor, normalizeFx } from '../lib/fx'
import { ResumenView } from './views/ResumenView'
import { MovimientosView } from './views/MovimientosView'
import { DocumentosView } from './views/DocumentosView'
import { BalanceView } from './views/BalanceView'
import { CierresView } from './views/CierresView'
import { RecurrentesView } from './views/RecurrentesView'
import { fmtDate } from './views/shared'
import type { Locale } from '@/i18n/config'
import {
  FINANCE_VIEWS, DEFAULT_FINANCE_VIEW,
  type FinanceRange, type FinanceViewId,
} from '../types/finances'

/**
 * The `/finanzas` shell (PRP 05): header + rail + content pane.
 *
 * The responsive-rail classes are copied from `DeckShell` on purpose rather
 * than extracted into a shared `<Rail>`. Two consumers with different headers
 * don't justify an abstraction, and a premature one would have to be unwound
 * the first time either shell needs something the other doesn't.
 *
 * The rail has NO drawer state: a horizontally scrollable strip on mobile, a
 * vertical column on desktop, pure CSS. Nothing to open, close or keep in sync.
 *
 * `useFinances()` lives HERE, above the views, so switching views never
 * refetches — and the range selector stays global, because a range that reset
 * per view would make two views silently incomparable.
 */

const RAIL: { id: FinanceViewId; icon: LucideIcon }[] = [
  { id: 'resumen', icon: LayoutDashboard },
  { id: 'movimientos', icon: ArrowLeftRight },
  { id: 'documentos', icon: FileText },
  { id: 'balance', icon: Landmark },
  { id: 'cierres', icon: CalendarCheck },
  { id: 'recurrentes', icon: CalendarClock },
]

const ALL_VIEWS = new Set<string>(FINANCE_VIEWS)

/**
 * Views that only exist in `family` mode (PRP 01's module setting). A company
 * handles statements and household debt completely differently, so rather than
 * show a half-fitting screen, `business` mode simply doesn't carry these —
 * a future epic gives that mode its own treatment.
 */
const FAMILY_ONLY: FinanceViewId[] = ['documentos']

// `word` is a suffix into finances.ranges.* — not literal text.
const RANGES: { id: FinanceRange; label: string; word: string }[] = [
  { id: '30d', label: '30D', word: 'days30' },
  { id: '3m', label: '3M', word: 'months3' },
  { id: '6m', label: '6M', word: 'months6' },
  { id: '12m', label: '12M', word: 'months12' },
]

export function FinancesShell() {
  const t = useTranslations('finances')
  const tRail = useTranslations('finances.rail')
  const locale = useLocale() as Locale
  const router = useRouter()
  const searchParams = useSearchParams()
  const { data, range, setRange, loading, error, refetch } = useFinances()

  const { moduleState } = useModules()
  const { isOwner } = useAuth()
  const familyMode = (moduleState('finances')?.mode ?? 'family') === 'family'
  const rail = familyMode ? RAIL : RAIL.filter((r) => !FAMILY_ONLY.includes(r.id))

  const rawView = searchParams.get('view') ?? DEFAULT_FINANCE_VIEW
  const candidate: FinanceViewId = ALL_VIEWS.has(rawView) ? (rawView as FinanceViewId) : DEFAULT_FINANCE_VIEW
  // A deep link to a view this mode doesn't have falls back rather than
  // rendering an empty pane: the URL may be a bookmark from a family-mode
  // installation, and a blank screen would read as a bug.
  const view: FinanceViewId =
    !familyMode && FAMILY_ONLY.includes(candidate) ? DEFAULT_FINANCE_VIEW : candidate

  const navigate = useCallback(
    (next: FinanceViewId) => {
      router.replace(next === DEFAULT_FINANCE_VIEW ? '/finanzas' : `/finanzas?view=${next}`, { scroll: false })
    },
    [router],
  )

  const latest = data?.snapshots[0] ?? null
  // The FX line used to read `summary.fx.usd_mxn` with a literal "MXN/USD"
  // suffix — a leftover from before the base currency became configurable,
  // which renders blank under any other base. Derived from the rate table now.
  const base = data?.summary.base_currency
  const secondary = base ? secondaryCurrencyFor(base) : null
  const secondaryRate =
    data && base && secondary ? normalizeFx(data.summary.fx, base).rates[secondary] : null

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header — global across views: the range applies everywhere. */}
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle px-4 py-3 md:px-6">
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <Wallet size={22} className="text-primary" /> {t('title')}
          </h1>
          {data && (
            <p className="text-[11px] text-muted mt-1">
              {latest && t('lastClosePrefix', { date: fmtDate(latest.snapshot_date, locale) })}
              {secondaryRate != null && secondary && base
                ? t('fxRate', { rate: secondaryRate.toFixed(4), secondary, base })
                : null}
              {data.summary.fx_stale && <span className="text-warning"> · {t('fxFallback')}</span>}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <RangeToggle value={range} onChange={setRange} />
          <button
            onClick={refetch}
            className="nav-item text-xs border border-border-subtle px-3 py-1.5 rounded-lg"
            title={t('refresh')}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Rail: horizontal strip on mobile, column on desktop. */}
        <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-border-subtle px-2 py-1.5 md:w-44 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:px-2 md:py-3">
          {rail.map(({ id, icon: Icon }) => {
            const isActive = view === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                className={`nav-item w-auto shrink-0 whitespace-nowrap text-sm md:w-full md:text-xs ${isActive ? 'nav-item-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="size-5 md:size-[15px]" />
                <span className="truncate">{tRail(id)}</span>
              </button>
            )
          })}
        </nav>

        <main className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
          {loading && !data && <LoadingSkeleton />}
          {!loading && (error || !data) && <LoadFailed error={error} onRetry={refetch} />}
          {data && (
            <>
              {view === 'resumen' && <ResumenView data={data} />}
              {view === 'movimientos' && (
                <MovimientosView
                  data={data}
                  range={range}
                  onGoToDocuments={() => navigate('documentos')}
                  onChanged={refetch}
                />
              )}
              {view === 'documentos' && <DocumentosView isOwner={isOwner} />}
              {view === 'balance' && <BalanceView data={data} showDebts={familyMode} />}
              {view === 'cierres' && <CierresView data={data} />}
              {view === 'recurrentes' && <RecurrentesView data={data} />}
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function RangeToggle({ value, onChange }: { value: FinanceRange; onChange: (r: FinanceRange) => void }) {
  const t = useTranslations('finances')
  return (
    <div className="flex gap-0.5 rounded-lg bg-card p-0.5">
      {RANGES.map((r) => (
        <button
          key={r.id}
          onClick={() => onChange(r.id)}
          className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
            value === r.id ? 'bg-primary/20 text-primary' : 'text-muted hover:text-foreground'
          }`}
          title={t(`ranges.${r.word}`)}
        >
          {r.label}
        </button>
      ))}
    </div>
  )
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => <div key={i} className="h-24 rounded-2xl bg-card animate-pulse" />)}
      </div>
      <div className="h-72 rounded-2xl bg-card animate-pulse" />
    </div>
  )
}

function LoadFailed({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  const t = useTranslations('finances')
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
      <Wallet size={28} className="text-muted" />
      <p className="text-sm text-muted max-w-sm">{t('loadFailed', { error: error ? `: ${error}` : '' })}</p>
      <button onClick={onRetry} className="nav-item text-xs border border-border-subtle px-3">
        <RefreshCw size={13} /> {t('retry')}
      </button>
    </div>
  )
}
