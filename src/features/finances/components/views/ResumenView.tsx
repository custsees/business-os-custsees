'use client'

import { useTranslations, useLocale } from 'next-intl'
import { TrendingDown, TrendingUp, AlertTriangle } from 'lucide-react'
import { categoryColor, incomeColor } from '../../lib/financeColors'
import { categoryLabel } from '../../lib/financeCategoryLabels'
import { InfoTip } from '../InfoTip'
import { IncomeExpenseCurve } from '../FinanceCharts'
import { SECTION_TITLE, EmptyHint, fmt } from './shared'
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
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard
          label={t('kpi.netWorth')} edu={t('edu.netWorth')}
          value={close?.liquid_base != null ? fmt(close.liquid_base, locale, baseCurrency) : '—'}
          sub={close?.liquid_secondary != null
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
      </div>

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
