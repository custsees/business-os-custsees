'use client'

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import {
  Wallet, RefreshCw, LayoutDashboard, ArrowLeftRight, FileText, Landmark,
  CalendarCheck, CalendarClock, PieChart, PiggyBank, type LucideIcon,
} from 'lucide-react'
import { useModules } from '@/shared/hooks/useModules'
import { useAuth } from '@/hooks/useAuth'
import { useFinances } from '../hooks/useFinances'
import { secondaryCurrencyFor, normalizeFx } from '../lib/fx'
import {
  periodFromParam, periodToParam, DEFAULT_PERIOD, type FinancePeriod,
} from '../lib/period-client'
import { PeriodPicker } from './PeriodPicker'
import { ResumenView } from './views/ResumenView'
import { GastosView } from './views/GastosView'
import { MovimientosView } from './views/MovimientosView'
import { DocumentosView } from './views/DocumentosView'
import { BalanceView } from './views/BalanceView'
import { InversionesView } from './views/InversionesView'
import { CierresView } from './views/CierresView'
import { RecurrentesView } from './views/RecurrentesView'
import { fmtDate } from './views/shared'
import type { Locale } from '@/i18n/config'
import { FINANCE_VIEWS, DEFAULT_FINANCE_VIEW, type FinanceViewId } from '../types/finances'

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
  { id: 'gastos', icon: PieChart },
  { id: 'movimientos', icon: ArrowLeftRight },
  { id: 'documentos', icon: FileText },
  { id: 'balance', icon: Landmark },
  { id: 'inversiones', icon: PiggyBank },
  { id: 'cierres', icon: CalendarCheck },
  { id: 'recurrentes', icon: CalendarClock },
]

const ALL_VIEWS = new Set<string>(FINANCE_VIEWS)

/**
 * Views that only exist in `family` mode (PRP 01's module setting). A company
 * handles statements and household debt completely differently, so rather than
 * show a half-fitting screen, `business` mode simply doesn't carry these —
 * a future epic gives that mode its own treatment. `inversiones` (PRP 24)
 * joins `documentos` here for the same reason `BalanceView` already hides its
 * debts/investments cards in business mode (`showDebts={familyMode}`) — a
 * standalone Inversiones tab that ignores that same gate would be exactly the
 * half-fitting screen this comment is about.
 */
const FAMILY_ONLY: FinanceViewId[] = ['documentos', 'inversiones']

/**
 * The `gastos` view answers a calendar question ("where did 2026 go"), so it
 * opens on the calendar year while `/finanzas` keeps its rolling 30 days.
 * Only applied when the URL carries no period of its own — a shared link always
 * wins over a per-view default, or the link wouldn't mean what it showed.
 */
const VIEW_DEFAULT_PERIOD: Partial<Record<FinanceViewId, (today: string) => FinancePeriod>> = {
  gastos: (today) => ({ kind: 'year', year: Number(today.slice(0, 4)) }),
}

export function FinancesShell() {
  const t = useTranslations('finances')
  const tRail = useTranslations('finances.rail')
  const locale = useLocale() as Locale
  const router = useRouter()
  const searchParams = useSearchParams()

  const rawView = searchParams.get('view') ?? DEFAULT_FINANCE_VIEW
  const candidate: FinanceViewId = ALL_VIEWS.has(rawView) ? (rawView as FinanceViewId) : DEFAULT_FINANCE_VIEW
  const periodParam = searchParams.get('period')
  const initialPeriod = periodParam
    ? periodFromParam(periodParam)
    : (VIEW_DEFAULT_PERIOD[candidate]?.(todayISO()) ?? DEFAULT_PERIOD)

  const {
    data, period, setPeriod, range, accounts, setAccounts, loading, error, refetch,
  } = useFinances(initialPeriod)

  const { moduleState } = useModules()
  const { isOwner } = useAuth()
  const familyMode = (moduleState('finances')?.mode ?? 'family') === 'family'
  const rail = familyMode ? RAIL : RAIL.filter((r) => !FAMILY_ONLY.includes(r.id))
  // A deep link to a view this mode doesn't have falls back rather than
  // rendering an empty pane: the URL may be a bookmark from a family-mode
  // installation, and a blank screen would read as a bug.
  const view: FinanceViewId =
    !familyMode && FAMILY_ONLY.includes(candidate) ? DEFAULT_FINANCE_VIEW : candidate

  /**
   * View and period both live in the URL, so "spending in 2026" is a link.
   * Written together in one `replace` — two separate writes would race and the
   * second would clobber the first's param.
   */
  const writeUrl = useCallback(
    (nextView: FinanceViewId, nextPeriod: FinancePeriod) => {
      const params = new URLSearchParams()
      if (nextView !== DEFAULT_FINANCE_VIEW) params.set('view', nextView)
      params.set('period', periodToParam(nextPeriod))
      const qs = params.toString()
      router.replace(qs ? `/finanzas?${qs}` : '/finanzas', { scroll: false })
    },
    [router],
  )

  const navigate = useCallback(
    (next: FinanceViewId) => {
      // Switching INTO a view with its own default period adopts it, unless the
      // user has already chosen one — changing someone's explicit selection
      // because they clicked a rail item is the kind of "helpful" that loses work.
      const viewDefault = VIEW_DEFAULT_PERIOD[next]?.(todayISO())
      const nextPeriod = viewDefault && !periodParam ? viewDefault : period
      if (nextPeriod !== period) setPeriod(nextPeriod)
      writeUrl(next, nextPeriod)
    },
    [period, periodParam, setPeriod, writeUrl],
  )

  const changePeriod = useCallback(
    (p: FinancePeriod) => {
      setPeriod(p)
      writeUrl(candidate, p)
    },
    [candidate, setPeriod, writeUrl],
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
          <PeriodPicker
            value={period}
            onChange={changePeriod}
            firstMovement={data?.summary.coverage.first_movement ?? null}
            today={todayISO()}
          />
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
              {view === 'gastos' && (
                <GastosView
                  data={data}
                  period={period}
                  onPeriodChange={changePeriod}
                  accountFilter={accounts}
                  onAccountFilterChange={setAccounts}
                  onChanged={refetch}
                />
              )}
              {view === 'movimientos' && (
                <MovimientosView
                  data={data}
                  range={range}
                  onGoToDocuments={() => navigate('documentos')}
                  onChanged={refetch}
                />
              )}
              {view === 'documentos' && <DocumentosView isOwner={isOwner} />}
              {view === 'balance' && (
                <BalanceView data={data} showDebts={familyMode} onGoToInvestments={() => navigate('inversiones')} />
              )}
              {view === 'inversiones' && <InversionesView data={data} />}
              {view === 'cierres' && <CierresView data={data} />}
              {view === 'recurrentes' && <RecurrentesView data={data} />}
            </>
          )}
        </main>
      </div>
    </div>
  )
}

/**
 * "Today" in the browser's own zone. Only used to bound the period PICKER (no
 * future months, which year to open on) — never for math. Every figure on the
 * page is computed server-side against `FINANCE_TZ`, and a client whose clock
 * disagrees would otherwise quietly produce a different window than the one
 * the numbers came from.
 */
function todayISO(): string {
  return new Date().toLocaleDateString('en-CA')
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
