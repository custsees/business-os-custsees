'use client'

import { useTranslations, useLocale } from 'next-intl'
import { TrendingDown, TrendingUp, AlertTriangle, CalendarClock } from 'lucide-react'
import { categoryColor, incomeColor } from '../../lib/financeColors'
import { categoryLabel } from '../../lib/financeCategoryLabels'
import { InfoTip } from '../InfoTip'
import { IncomeExpenseCurve } from '../FinanceCharts'
import { SECTION_TITLE, EmptyHint, fmt, fmtDate } from './shared'
import type { Locale } from '@/i18n/config'
import type { FinancesPayload, FinanceSummary } from '../../types/finances'

/** "How am I doing" at a glance: KPIs, the one curve, and where it went. */
export function ResumenView({ data }: { data: FinancesPayload }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const { summary, movements } = data
  const baseCurrency = summary.base_currency
  const close = summary.latest_close

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <KpiCard
          label={t('kpi.netWorth')} edu={t('edu.netWorth')}
          value={close?.liquid_base != null ? fmt(close.liquid_base, locale, baseCurrency) : '—'}
          sub={close?.liquid_secondary != null && close.secondary_currency
            ? `${fmt(close.liquid_secondary, locale, close.secondary_currency)} ${close.secondary_currency}`
            : t('noClose')}
          delta={close?.delta_liquid_base}
          deltaCurrency={baseCurrency}
        />
        <KpiCard
          label={t('kpi.income')} edu={t('edu.income')} valueTone="text-success"
          value={fmt(summary.income_range_base, locale, baseCurrency)}
          sub={summary.cashflow_range_base >= 0
            ? t('cashFlowPositive', { amount: fmt(summary.cashflow_range_base, locale, baseCurrency) })
            : t('cashFlowNegative', { amount: fmt(summary.cashflow_range_base, locale, baseCurrency) })}
        />
        <KpiCard
          label={t('kpi.expenses')} edu={t('edu.expenses')} valueTone="text-error"
          value={fmt(summary.burn_range_base, locale, baseCurrency)}
          sub={t('expensesRecorded', { count: movements.filter((m) => m.type === 'gasto').length })}
        />
        <KpiCard
          label={t('kpi.runway')} edu={t('edu.runway')}
          value={summary.runway_months != null ? t('runwayMonths', { n: summary.runway_months }) : '—'}
          sub={summary.monthly_burn_base > 0
            ? t('burnAverage', { amount: fmt(summary.monthly_burn_base, locale, baseCurrency) })
            : t('noBurnInRange')}
          warn={summary.runway_low_confidence && summary.runway_months != null ? t('lowConfidenceEstimate') : undefined}
        />
        {/* Savings rate: the one number that summarizes the rest. Renders an
            em dash, never "0%", when there is no income for the range — a
            divide-by-zero must not reach the screen looking like a real
            figure. */}
        <KpiCard
          label={t('insights.savingsRate')} edu={t('insights.savingsRateEdu')}
          value={summary.savings_rate != null ? `${Math.round(summary.savings_rate * 100)}%` : '—'}
          valueTone={
            summary.savings_rate == null ? undefined
              : summary.savings_rate < 0 ? 'text-error'
                : summary.savings_rate > 0 ? 'text-success' : undefined
          }
          sub={summary.savings_rate_prev != null
            ? t('insights.savingsRatePrev', { pct: Math.round(summary.savings_rate_prev * 100) })
            : t('insights.noPriorPeriod')}
        />
      </div>

      <UpcomingStrip summary={summary} />

      <IncomeExpenseCurve series={summary.series} days={summary.days} baseCurrency={baseCurrency} />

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
    </div>
  )
}

/**
 * What is already committed. Different in kind from everything above it: the
 * KPIs are what HAPPENED, this is what is already spoken for. A family reading
 * "runway 2.9 months" without knowing that 18k of rent lands next week is
 * seeing half the picture.
 */
function UpcomingStrip({ summary }: { summary: FinanceSummary }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const base = summary.base_currency
  if (summary.upcoming_charges.length === 0) return null
  const next30 = summary.upcoming_charges.filter(
    (c) => Math.round((Date.parse(`${c.date}T00:00:00Z`) - Date.now()) / 86400000) <= 30,
  )
  return (
    <section className="titanium-panel rounded-2xl p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 className={SECTION_TITLE}><CalendarClock size={13} /> {t('insights.upcomingTitle')}</h2>
        <div className="flex items-baseline gap-4 text-right">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-muted font-semibold">{t('insights.next30')}</p>
            <p className="text-base font-bold tabular-nums">{fmt(summary.committed_30_base, locale, base)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest text-muted font-semibold">{t('insights.next60')}</p>
            <p className="text-base font-bold tabular-nums text-muted">{fmt(summary.committed_60_base, locale, base)}</p>
          </div>
        </div>
      </div>
      <div className="space-y-1">
        {next30.slice(0, 8).map((c, i) => (
          <div key={`${c.name}-${c.date}-${i}`} className="flex items-center gap-2.5 text-sm py-1 border-b border-border-subtle last:border-0">
            <span className="text-[11px] text-muted tabular-nums w-14 shrink-0">{fmtDate(c.date, locale)}</span>
            <span className="flex-1 min-w-0 truncate text-foreground/85">{c.name}</span>
            <span className="tabular-nums font-medium shrink-0">
              {fmt(c.amount, locale, c.currency)} <span className="text-[10px] text-muted">{c.currency}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

function KpiCard({ label, value, sub, delta, deltaCurrency, edu, warn, valueTone }: {
  label: string; value: string; sub?: string; delta?: number | null
  /** Required whenever `delta` is present: the figure is in the BASE, not always MXN. */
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

function CategoryBars({ summary }: { summary: FinanceSummary }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const cats = summary.burn_by_category
  if (!cats.length) return <EmptyHint title={t('noExpensesInRange')} body={t('noExpensesInRangeBody')} />
  const max = cats[0].total_base
  const prevByCategory = new Map(summary.burn_by_category_prev.map((c) => [c.category, c.total_base]))
  const hasPrior = summary.burn_by_category_prev.length > 0

  // Sorted by largest CHANGE, not largest total. A category that is always big
  // is not news; the mover is the story, and burying it under housing every
  // single month is how a comparison stops being read.
  const withDelta = cats
    .map((c) => {
      const prev = prevByCategory.get(c.category) ?? 0
      return { ...c, prev, delta: c.total_base - prev }
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))

  return (
    <div className="space-y-2">
      {withDelta.map((c) => {
        const pct = c.prev > 0 ? Math.round((c.delta / c.prev) * 100) : null
        return (
          <div key={c.category}>
            <div className="flex items-center justify-between text-xs mb-0.5 gap-2">
              <span className="text-foreground/80 truncate">{categoryLabel(c.category, t)}</span>
              <span className="tabular-nums text-muted shrink-0">
                {hasPrior && c.delta !== 0 && (
                  <span className={c.delta > 0 ? 'text-error' : 'text-success'}>
                    {c.delta > 0 ? '+' : '−'}{fmt(Math.abs(c.delta), locale, summary.base_currency)}
                    {pct != null ? ` (${c.delta > 0 ? '+' : ''}${pct}%)` : ''}{' · '}
                  </span>
                )}
                {fmt(c.total_base, locale, summary.base_currency)} · {c.count}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-card overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${Math.max(4, (c.total_base / max) * 100)}%`, backgroundColor: categoryColor(c.category) }} />
            </div>
          </div>
        )
      })}
      {hasPrior && (
        <p className="text-[10px] text-muted pt-1">
          {t('insights.vsPriorWindow', { amount: fmt(summary.burn_prev_range_base, locale, summary.base_currency) })}
        </p>
      )}
    </div>
  )
}

function IncomeBars({ summary }: { summary: FinanceSummary }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const src = summary.income_by_source
  if (!src.length) return <EmptyHint title={t('noIncomeInRange')} body={t('noIncomeInRangeBody')} />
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
