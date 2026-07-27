'use client'

import Link from 'next/link'
import { useTranslations, useLocale } from 'next-intl'
import {
  Wallet, TrendingDown, TrendingUp, Landmark, HandCoins, ArrowLeftRight, RefreshCw,
  CalendarClock, AlertTriangle,
} from 'lucide-react'
import { useFinances } from '../hooks/useFinances'
import { accountColor, categoryColor, incomeColor } from '../lib/financeColors'
import { categoryLabel } from '../lib/financeCategoryLabels'
import { InfoTip } from './InfoTip'
import { IncomeExpenseCurve } from './FinanceCharts'
import { formatCurrency } from '@/lib/format/currency'
import { formatDate } from '@/lib/format/date'
import type { Locale } from '@/i18n/config'
import type {
  FinanceAccount, FinanceMovement, FinanceRange, FinanceSnapshot, FinanceSummary, SnapshotBalance,
} from '../types/finances'

// `word` es un sufijo hacia finances.ranges.* (no texto literal).
const RANGES: { id: FinanceRange; label: string; word: string }[] = [
  { id: '30d', label: '30D', word: 'days30' },
  { id: '3m', label: '3M', word: 'months3' },
  { id: '6m', label: '6M', word: 'months6' },
  { id: '12m', label: '12M', word: 'months12' },
]

const SECTION_TITLE = 'text-xs uppercase tracking-widest text-muted font-semibold flex items-center gap-2'

// `currency` es obligatoria: antes era `= 'MXN'`, y ese default es como MXN
// dejó de ser una elección de configuración para volverse un supuesto fijo.
function fmt(n: number, locale: Locale, currency: string) {
  return formatCurrency(n, locale, currency)
}
function fmtDate(iso: string, locale: Locale) {
  return formatDate(new Date(`${iso}T12:00:00`), locale, { day: 'numeric', month: 'short' })
}

// `label` es un sufijo hacia finances.movementType.* (no texto literal).
const MOVEMENT_META: Record<string, { label: string; icon: typeof Wallet; tone: string }> = {
  gasto: { label: 'expense', icon: TrendingDown, tone: 'text-error' },
  ingreso: { label: 'income', icon: TrendingUp, tone: 'text-success' },
  transferencia: { label: 'transfer', icon: ArrowLeftRight, tone: 'text-muted' },
  prestamo: { label: 'loan', icon: HandCoins, tone: 'text-warning' },
  pago_deuda: { label: 'debtPayment', icon: HandCoins, tone: 'text-success' },
  ajuste: { label: 'adjustment', icon: RefreshCw, tone: 'text-muted' },
}

export function FinancesPage() {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const { data, range, setRange, loading, error, refetch } = useFinances()

  if (loading && !data) {
    return (
      <div className="h-full overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="h-8 w-48 rounded-lg bg-card animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-24 rounded-2xl bg-card animate-pulse" />)}
        </div>
        <div className="h-72 rounded-2xl bg-card animate-pulse" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <Wallet size={28} className="text-muted" />
        <p className="text-sm text-muted max-w-sm">{t('loadFailed', { error: error ? `: ${error}` : '' })}</p>
        <button onClick={refetch} className="nav-item text-xs border border-border-subtle px-3">
          <RefreshCw size={13} /> {t('retry')}
        </button>
      </div>
    )
  }

  const { summary, snapshots, movements, accounts } = data
  const latest = snapshots[0] ?? null
  // La base en la que vienen TODAS las cifras `*_base` del payload, y el
  // cierre más reciente ya recalculado en esa base (el API no confía en las
  // columnas guardadas, que pueden estar en una base anterior).
  const baseCurrency = summary.base_currency
  const close = summary.latest_close

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6 space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <Wallet size={24} className="text-primary" /> {t('title')}
          </h1>
          <p className="text-[11px] text-muted mt-1.5">
            {latest && t('lastClosePrefix', { date: fmtDate(latest.snapshot_date, locale) })}FX {summary.fx.usd_mxn} MXN/USD
            {summary.fx_stale && <span className="text-warning"> · {t('fxFallback')}</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <RangeToggle value={range} onChange={setRange} />
          <Link
            href="/finanzas/cobros"
            className="nav-item text-xs border border-border-subtle px-3 py-1.5 rounded-lg"
            title={t('fixedChargesTitle')}
          >
            <CalendarClock size={13} /> {t('fixedCharges')}
          </Link>
          <button onClick={refetch} className="nav-item text-xs border border-border-subtle px-3 py-1.5 rounded-lg" title={t('refresh')}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard
          label={t('kpi.netWorth')} edu={t('edu.netWorth')}
          value={close?.liquid_base != null ? fmt(close.liquid_base, locale, baseCurrency) : '—'}
          sub={close?.liquid_secondary != null ? `${fmt(close.liquid_secondary, locale, close.secondary_currency)} ${close.secondary_currency}` : t('noClose')}
          delta={close?.delta_liquid_base}
          deltaCurrency={baseCurrency}
        />
        <KpiCard
          label={t('kpi.income')} edu={t('edu.income')} valueTone="text-success"
          value={fmt(summary.income_range_base, locale, baseCurrency)}
          sub={summary.cashflow_range_base >= 0 ? t('cashFlowPositive', { amount: fmt(summary.cashflow_range_base, locale, baseCurrency) }) : t('cashFlowNegative', { amount: fmt(summary.cashflow_range_base, locale, baseCurrency) })}
        />
        <KpiCard
          label={t('kpi.expenses')} edu={t('edu.expenses')} valueTone="text-error"
          value={fmt(summary.burn_range_base, locale, baseCurrency)}
          sub={t('expensesRecorded', { count: movements.filter((m) => m.type === 'gasto').length })}
        />
        <KpiCard
          label={t('kpi.runway')} edu={t('edu.runway')}
          value={summary.runway_months != null ? t('runwayMonths', { n: summary.runway_months }) : '—'}
          sub={summary.monthly_burn_base > 0 ? t('burnAverage', { amount: fmt(summary.monthly_burn_base, locale, baseCurrency) }) : t('noBurnInRange')}
          warn={summary.runway_low_confidence && summary.runway_months != null ? t('lowConfidenceEstimate') : undefined}
        />
      </div>

      {/* La ÚNICA gráfica */}
      <IncomeExpenseCurve series={summary.series} days={summary.days} baseCurrency={summary.base_currency} />

      {/* Cuentas */}
      <section className="titanium-panel rounded-2xl p-4 space-y-3">
        <h2 className={SECTION_TITLE}>
          <Landmark size={13} /> {t('accountsSnapshot', { date: latest ? fmtDate(latest.snapshot_date, locale) : '—' })}
        </h2>
        {latest ? <AccountBalances balances={latest.balances} accounts={accounts} />
          : <EmptyHint title={t('noClosesYet')} body={t('noClosesYetBody')} />}
      </section>

      {/* Categorías: gastos + ingresos EN LA MISMA FILA */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="titanium-panel rounded-2xl p-4 space-y-3">
          <h2 className={SECTION_TITLE}><TrendingDown size={13} className="text-error" /> {t('expensesByCategory')}</h2>
          <CategoryBars summary={summary} />
        </section>
        <section className="titanium-panel rounded-2xl p-4 space-y-3">
          <h2 className={SECTION_TITLE}><TrendingUp size={13} className="text-success" /> {t('incomeBySource')}</h2>
          <IncomeBars summary={summary} />
        </section>
      </div>

      {/* Movimientos */}
      <section className="titanium-panel rounded-2xl p-4 space-y-3">
        <h2 className={SECTION_TITLE}>{t('movementsLast', { range: t(`ranges.${RANGES.find((r) => r.id === range)?.word}`) })}</h2>
        <MovementsList movements={movements} />
      </section>

      {/* Cierres */}
      {snapshots.length > 0 && (
        <section className="titanium-panel rounded-2xl p-4 space-y-3">
          <h2 className={SECTION_TITLE}>{t('closesTitle')}</h2>
          <div className="space-y-2">{snapshots.slice(0, 6).map((s) => <SnapshotRow key={s.id} snapshot={s} />)}</div>
        </section>
      )}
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

function KpiCard({ label, value, sub, delta, deltaCurrency, edu, warn, valueTone }: {
  label: string; value: string; sub?: string; delta?: number | null
  /** Requerida cuando hay `delta`: la cifra viene en la base, no siempre MXN. */
  deltaCurrency?: string
  edu?: string; warn?: string; valueTone?: string
}) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  return (
    <div className="titanium-panel rounded-2xl p-4">
      <p className="text-[10px] uppercase tracking-widest text-muted font-semibold flex items-center gap-1">
        {label}{edu && <InfoTip text={edu} label={t('whatIs', { label })} />}
      </p>
      <p className={`text-lg md:text-xl font-bold mt-1 tabular-nums ${valueTone ?? ''}`}>{value}</p>
      <p className="text-[11px] text-muted mt-0.5 tabular-nums">
        {delta != null && (
          <span className={delta >= 0 ? 'text-success' : 'text-error'}>
            {delta >= 0 ? '+' : ''}{fmt(delta, locale, deltaCurrency ?? 'USD')} {t('vsPrevious')} ·{' '}
          </span>
        )}
        {sub}
      </p>
      {warn && (
        <p className="text-[10px] text-warning mt-1 flex items-center gap-1">
          <AlertTriangle size={10} /> {warn}
        </p>
      )}
    </div>
  )
}

function AccountBalances({ balances, accounts }: { balances: SnapshotBalance[]; accounts: FinanceAccount[] }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const kindByName = new Map(accounts.map((a) => [a.name, a.kind]))
  const liquid = balances.filter((b) => kindByName.get(b.account) !== 'por_cobrar')
  const receivables = balances.filter((b) => kindByName.get(b.account) === 'por_cobrar')

  const Row = ({ b }: { b: SnapshotBalance }) => (
    <div className="flex items-center gap-2 text-sm py-1 border-b border-border-subtle last:border-0">
      <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: accountColor(b.account) }} />
      <span className="text-foreground/80 flex-1 min-w-0 truncate">{b.account}</span>
      <span className="tabular-nums font-medium shrink-0">
        {fmt(b.balance, locale, b.currency)} <span className="text-[10px] text-muted">{b.currency}</span>
      </span>
    </div>
  )

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
      <div>{liquid.map((b) => <Row key={b.account} b={b} />)}</div>
      <div>
        {receivables.length > 0 && (
          <>
            <p className="text-[10px] uppercase tracking-widest text-muted font-semibold pt-1 flex items-center gap-1">
              {t('receivablesNonLiquid')} <InfoTip text={t('edu.receivables')} label={t('whatIsReceivables')} />
            </p>
            {receivables.map((b) => <Row key={b.account} b={b} />)}
          </>
        )}
      </div>
    </div>
  )
}

function CategoryBars({ summary }: { summary: FinanceSummary }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const cats = summary.burn_by_category
  if (!cats.length) {
    return <EmptyHint title={t('noExpensesInRange')} body={t('noExpensesInRangeBody')} />
  }
  const max = cats[0].total_base
  return (
    <div className="space-y-2">
      {cats.map((c) => (
        <div key={c.category}>
          <div className="flex items-center justify-between text-xs mb-0.5">
            <span className="text-foreground/80">{categoryLabel(c.category, t)}</span>
            <span className="tabular-nums text-muted">{fmt(c.total_base, locale, summary.base_currency)} · {c.count}</span>
          </div>
          <div className="h-1.5 rounded-full bg-card overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${Math.max(4, (c.total_base / max) * 100)}%`, backgroundColor: categoryColor(c.category) }} />
          </div>
        </div>
      ))}
    </div>
  )
}

function IncomeBars({ summary }: { summary: FinanceSummary }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const src = summary.income_by_source
  if (!src.length) {
    return <EmptyHint title={t('noIncomeInRange')} body={t('noIncomeInRangeBody')} />
  }
  const max = src[0].total_base
  return (
    <div className="space-y-2">
      {src.map((s) => (
        <div key={s.category}>
          <div className="flex items-center justify-between text-xs mb-0.5">
            <span className="text-foreground/80">{categoryLabel(s.category, t)}</span>
            <span className="tabular-nums text-muted">{fmt(s.total_base, locale, summary.base_currency)} · {s.count}</span>
          </div>
          <div className="h-1.5 rounded-full bg-card overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${Math.max(4, (s.total_base / max) * 100)}%`, backgroundColor: incomeColor(s.category) }} />
          </div>
        </div>
      ))}
    </div>
  )
}

function MovementsList({ movements }: { movements: FinanceMovement[] }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  if (!movements.length) {
    return <EmptyHint title={t('noMovementsInRange')} body={t('noMovementsInRangeBody')} />
  }
  return (
    <div className="space-y-1">
      {movements.slice(0, 40).map((m) => {
        const meta = MOVEMENT_META[m.type] ?? MOVEMENT_META.ajuste
        const Icon = meta.icon
        return (
          <div key={m.id} className="flex items-center gap-3 py-1.5 border-b border-border-subtle last:border-0 text-sm">
            <Icon size={14} className={`shrink-0 ${meta.tone}`} />
            <span className="text-[11px] text-muted tabular-nums w-12 shrink-0">{fmtDate(m.date, locale)}</span>
            <div className="flex-1 min-w-0">
              <span className="block truncate text-foreground/85">
                {m.type === 'gasto' && categoryLabel(m.category ?? 'otros', t)}
                {m.type === 'ingreso' && t('incomeCategory', { category: categoryLabel(m.category ?? 'otros', t) })}
                {['transferencia', 'prestamo', 'pago_deuda'].includes(m.type) && t('transferLine', { label: t(`movementType.${meta.label}`), from: m.account_name ?? '', to: m.counter_account_name ?? '' })}
                {m.type === 'ajuste' && t('movementType.adjustment')}
                {m.note && <span className="text-muted"> · {m.note}</span>}
              </span>
              {m.account_name && (
                <span className="inline-flex md:hidden items-center gap-1 mt-0.5 text-[10px] text-muted">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accountColor(m.account_name) }} />
                  {m.account_name}
                </span>
              )}
            </div>
            <span className="hidden md:inline text-[11px] text-muted shrink-0">{m.account_name}</span>
            <span className={`tabular-nums font-medium shrink-0 ${m.type === 'gasto' ? 'text-error' : m.type === 'ingreso' ? 'text-success' : ''}`}>
              {m.type === 'gasto' ? '−' : m.type === 'ingreso' ? '+' : ''}
              {fmt(m.amount, locale, m.currency)} <span className="text-[10px] text-muted">{m.currency}</span>
            </span>
          </div>
        )
      })}
    </div>
  )
}

function SnapshotRow({ snapshot }: { snapshot: FinanceSnapshot }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  return (
    <div className="flex items-center gap-3 text-sm py-1.5 border-b border-border-subtle last:border-0">
      <span className="text-[11px] text-muted tabular-nums w-14 shrink-0">{fmtDate(snapshot.snapshot_date, locale)}</span>
      <span className="flex-1 min-w-0 truncate text-foreground/85">
        {t('liquidNetWorth', {
          liquid: snapshot.liquid_base != null ? fmt(snapshot.liquid_base, locale, snapshot.base_currency) : '—',
          netWorth: snapshot.net_worth_base != null ? fmt(snapshot.net_worth_base, locale, snapshot.base_currency) : '—',
        })}
        {snapshot.notes && <span className="text-muted"> · {snapshot.notes}</span>}
      </span>
      {snapshot.delta_liquid_base != null && (
        <span className={`tabular-nums text-xs shrink-0 ${snapshot.delta_liquid_base >= 0 ? 'text-success' : 'text-error'}`}>
          {snapshot.delta_liquid_base >= 0 ? '+' : ''}{fmt(snapshot.delta_liquid_base, locale, snapshot.base_currency)}
        </span>
      )}
    </div>
  )
}

function EmptyHint({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border-subtle p-3">
      <p className="text-xs font-medium text-foreground/80">{title}</p>
      <p className="text-[11px] text-muted mt-1 leading-snug">{body}</p>
    </div>
  )
}
