'use client'

import { useMemo } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  PieChart, Pie, Cell, BarChart, Bar, ReferenceLine,
} from 'recharts'
import { Activity } from 'lucide-react'
import { formatCurrency } from '@/lib/format/currency'
import { formatDate } from '@/lib/format/date'
import { LOCALE_TAG, type Locale } from '@/i18n/config'
import type { FinanceAccount, FinanceSnapshot, SeriesPoint, YearSpending } from '../types/finances'
import { LIABILITY_KINDS } from '../types/finances'
import { normalizeFx, toBase } from '../lib/fx'
import { categoryColor } from '../lib/financeColors'
import { categoryLabel } from '../lib/financeCategoryLabels'

// Tooltip unificado al design system.
const CHART_TOOLTIP: React.CSSProperties = {
  backgroundColor: 'var(--surface-elevated)',
  border: '1px solid var(--glass-border)',
  borderRadius: 10,
  color: 'var(--foreground)',
  boxShadow: 'var(--shadow-lg)',
  fontSize: 12,
}
const CHART_TOOLTIP_LABEL: React.CSSProperties = { color: 'var(--muted)' }
const AXIS_TICK = { fill: 'rgba(255,255,255,0.4)', fontSize: 10 }
const GRID_STROKE = 'rgba(255,255,255,0.04)'

const INCOME = '#10B981' // verde
const EXPENSE = '#EF4444' // rojo

/** Etiqueta corta del eje Y. El símbolo sale de Intl para la moneda real en
 *  vez de un '$' fijo — con base EUR un '$' sería sencillamente falso. */
function makeAxisFormatter(locale: string, currency: string) {
  const symbol =
    new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 })
      .formatToParts(0)
      .find((part) => part.type === 'currency')?.value ?? ''
  return (v: number) => (Math.abs(v) >= 1000 ? `${symbol}${(v / 1000).toFixed(0)}k` : `${symbol}${v}`)
}

/**
 * La ÚNICA gráfica del dashboard: curva de INGRESOS (verde) vs GASTOS (rojo) ACUMULADOS
 * a lo largo del rango seleccionado. La distancia entre las dos curvas = tu neto del período.
 *
 * Los dataKeys "Ingresos"/"Gastos" quedan literales (Recharts los usa como identidad de
 * serie) — solo la ETIQUETA mostrada (leyenda/tooltip) se traduce, via los formatters.
 */
export function IncomeExpenseCurve({
  series,
  days,
  baseCurrency,
}: {
  series: SeriesPoint[]
  days: number
  /** La moneda en que vienen las cifras. Requerida: la gráfica solía asumir
   *  MXN y rotular '$' encima de matemática MXN — con base configurable eso
   *  sería un número correcto con el símbolo equivocado. */
  baseCurrency: string
}) {
  const t = useTranslations('finances.chart')
  const locale = useLocale() as Locale
  const seriesLabel = (name: string) => (name === 'Ingresos' ? t('income') : name === 'Gastos' ? t('expenses') : name)
  const fullAmount = (v: number) => formatCurrency(Math.round(v), locale, baseCurrency, { maximumFractionDigits: 0 })
  const shortDate = (iso: string) => formatDate(new Date(`${iso}T12:00:00`), locale, { day: 'numeric', month: 'short' })
  const kfmt = makeAxisFormatter(LOCALE_TAG[locale], baseCurrency)

  const data = useMemo(
    () => series.map((p) => ({ date: shortDate(p.date), Ingresos: p.income_base, Gastos: p.expense_base })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, locale],
  )
  // Con muchos puntos (rangos largos) espaciamos los ticks del eje X.
  const tickInterval = days <= 31 ? 4 : days <= 92 ? 12 : Math.floor(days / 8)
  const hasData = series.some((p) => p.income_base > 0 || p.expense_base > 0)

  return (
    <section className="titanium-panel rounded-2xl p-4 space-y-3">
      <h2 className="text-xs uppercase tracking-widest text-muted font-semibold flex items-center gap-2">
        <Activity size={13} /> {t('incomeVsExpenses')}
      </h2>
      {!hasData ? (
        <p className="text-xs text-muted py-12 text-center">
          {t('emptyStatePrefix')}
          <span className="text-success"> {t('income').toLowerCase()}</span> {t('emptyStateAnd')}
          <span className="text-error"> {t('expenses').toLowerCase()}</span> {t('emptyStateSuffix')}
        </p>
      ) : (
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={data} margin={{ top: 6, right: 10, left: 6, bottom: 0 }}>
            <defs>
              <linearGradient id="incGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={INCOME} stopOpacity={0.3} />
                <stop offset="95%" stopColor={INCOME} stopOpacity={0} />
              </linearGradient>
              <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={EXPENSE} stopOpacity={0.28} />
                <stop offset="95%" stopColor={EXPENSE} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={GRID_STROKE} />
            <XAxis dataKey="date" tick={AXIS_TICK} interval={tickInterval} minTickGap={16} />
            <YAxis tick={AXIS_TICK} tickFormatter={kfmt} width={46} />
            <Tooltip
              contentStyle={CHART_TOOLTIP}
              labelStyle={CHART_TOOLTIP_LABEL}
              formatter={(value, name) => [fullAmount(Number(value)), seriesLabel(String(name))]}
            />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} formatter={(name) => seriesLabel(String(name))} />
            <Area type="monotone" dataKey="Ingresos" stroke={INCOME} fill="url(#incGrad)" strokeWidth={2.5} />
            <Area type="monotone" dataKey="Gastos" stroke={EXPENSE} fill="url(#expGrad)" strokeWidth={2.5} />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </section>
  )
}


// ─── Net worth over time (PRP 07) ───────────────────────────────────────────

const LIQUID = '#3B82F6'
const INVEST = '#8B5CF6'
const RECEIVABLE = '#14B8A6'
const DEBT = '#EF4444'
const NET = '#F59E0B'

/**
 * Net worth across every close, as a stacked area with **debts below the
 * axis**.
 *
 * A single net-worth line hides the composition, and composition is the whole
 * story for a family: net worth climbing because the mortgage is shrinking is
 * a completely different month from net worth climbing because they saved.
 * Debts render negative for the same reason they do everywhere else in this
 * epic — a 1.8M bar pointing up would say the opposite of the truth.
 *
 * Every point is recomputed from that snapshot's OWN raw balances and fx, so a
 * close written under a previous base currency plots in today's base instead
 * of as a 17x spike.
 */
export function NetWorthChart({
  snapshots,
  accounts,
  baseCurrency,
}: {
  snapshots: FinanceSnapshot[]
  accounts: FinanceAccount[]
  baseCurrency: string
}) {
  const t = useTranslations('finances.chart')
  const locale = useLocale() as Locale
  const kindByName = useMemo(() => new Map(accounts.map((a) => [a.name, a.kind as string])), [accounts])

  const data = useMemo(() => {
    return [...snapshots]
      .sort((a, b) => (a.snapshot_date < b.snapshot_date ? -1 : 1))
      .map((snap) => {
        const fx = normalizeFx(snap.fx, baseCurrency as never)
        let liquid = 0, invest = 0, receivable = 0, debt = 0
        for (const b of snap.balances ?? []) {
          const kind = kindByName.get(b.account)
          const amount = toBase(b.balance, b.currency, fx)
          if (kind && (LIABILITY_KINDS as readonly string[]).includes(kind)) debt += amount
          else if (kind === 'inversion') invest += amount
          else if (kind === 'por_cobrar') receivable += amount
          else liquid += amount
        }
        return {
          date: snap.snapshot_date,
          liquid: Math.round(liquid),
          invest: Math.round(invest),
          receivable: Math.round(receivable),
          debt: -Math.round(debt),
          net: Math.round(liquid + invest + receivable - debt),
        }
      })
  }, [snapshots, accounts, baseCurrency, kindByName])

  const fmtAxis = makeAxisFormatter(LOCALE_TAG[locale], baseCurrency)
  const fmtValue = (v: number) => formatCurrency(Math.abs(v), locale, baseCurrency)

  // Two closes is the minimum that shows a direction; one point is a dot.
  if (data.length < 2) {
    return (
      <div className="titanium-panel rounded-2xl p-4">
        <h2 className="text-xs uppercase tracking-widest text-muted font-semibold flex items-center gap-2">
          <Activity size={13} /> {t('netWorthTitle')}
        </h2>
        <p className="text-[11px] text-muted mt-2 leading-snug">{t('netWorthNeedsCloses')}</p>
      </div>
    )
  }

  return (
    <div className="titanium-panel rounded-2xl p-4">
      <h2 className="text-xs uppercase tracking-widest text-muted font-semibold flex items-center gap-2 mb-3">
        <Activity size={13} /> {t('netWorthTitle')}
      </h2>
      <div className="h-64 md:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 6, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={GRID_STROKE} vertical={false} />
            <XAxis
              dataKey="date"
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              tickFormatter={(d) => formatDate(new Date(`${String(d)}T12:00:00`), locale, { month: 'short', year: '2-digit' })}
            />
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={fmtAxis} width={52} />
            <Tooltip
              contentStyle={CHART_TOOLTIP}
              labelStyle={CHART_TOOLTIP_LABEL}
              formatter={(value, name) => [fmtValue(Number(value)), t(`netWorthSeries.${String(name)}`)]}
              labelFormatter={(label) => formatDate(new Date(`${String(label)}T12:00:00`), locale, { day: 'numeric', month: 'long', year: 'numeric' })}
            />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} formatter={(name) => t(`netWorthSeries.${String(name)}`)} />
            <Area type="monotone" dataKey="liquid" stackId="assets" stroke={LIQUID} fill={LIQUID} fillOpacity={0.35} />
            <Area type="monotone" dataKey="invest" stackId="assets" stroke={INVEST} fill={INVEST} fillOpacity={0.35} />
            <Area type="monotone" dataKey="receivable" stackId="assets" stroke={RECEIVABLE} fill={RECEIVABLE} fillOpacity={0.35} />
            <Area type="monotone" dataKey="debt" stackId="debt" stroke={DEBT} fill={DEBT} fillOpacity={0.28} />
            <Area type="monotone" dataKey="net" stroke={NET} strokeWidth={2} fill="none" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

// ─── PRP 23: the spending pair (donut + year-over-year) ─────────────────────

/**
 * The donut, as a SECOND view of the category table's data — never a source.
 *
 * `aria-hidden`: it renders nothing the table doesn't, and the table already
 * reads perfectly to a screen reader. Slices below `minShare` collapse into one
 * "rest" wedge because a ring of fourteen 1% slivers is decoration, not
 * information — the table, which collapses nothing, stays the place you go to
 * find a small category.
 */
export function CategoryDonut({ rows, total, base, minShare }: {
  rows: { category: string; total: number; share: number }[]
  total: number
  base: string
  minShare: number
}) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale

  const slices = useMemo(() => {
    const big = rows.filter((r) => r.share >= minShare)
    const restTotal = rows.filter((r) => r.share < minShare).reduce((s, r) => s + r.total, 0)
    const out = big.map((r) => ({
      key: r.category,
      name: categoryLabel(r.category, t),
      value: Math.round(r.total),
      fill: categoryColor(r.category),
    }))
    if (restTotal > 0) {
      out.push({ key: '__rest', name: t('gastos.restSlice'), value: Math.round(restTotal), fill: 'rgba(148,163,184,0.5)' })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, minShare, locale])

  if (total <= 0) return null

  return (
    <div className="relative" aria-hidden="true">
      <ResponsiveContainer width="100%" height={230}>
        <PieChart>
          <Pie
            data={slices}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="92%"
            paddingAngle={1.5}
            stroke="none"
            isAnimationActive={false}
          >
            {slices.map((s) => <Cell key={s.key} fill={s.fill} />)}
          </Pie>
          <Tooltip
            contentStyle={CHART_TOOLTIP}
            labelStyle={CHART_TOOLTIP_LABEL}
            formatter={(value, name) => [formatCurrency(Number(value), locale, base), String(name)]}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <p className="text-[10px] uppercase tracking-widest text-muted font-semibold">{t('gastos.colTotal')}</p>
        <p className="text-lg font-bold tabular-nums">{formatCurrency(total, locale, base)}</p>
      </div>
    </div>
  )
}

/**
 * Spending per calendar year, with Chase's dashed average line.
 *
 * The whole reason this component is more than five lines: **a partial year
 * must not look like a complete one.** This ledger's 2025 holds 16 days of
 * data; drawn as a plain bar beside 2026 it reads as a 110x jump in spending.
 * So partial years render hatched and carry a note, and the average line is
 * computed over COMPLETE years only — with fewer than two of those it doesn't
 * render at all, because a mean through one point is just that point wearing a
 * dashed line.
 */
export function YearComparison({ data, period, onPickYear }: {
  data: { summary: { spending_by_year: YearSpending[]; base_currency: string } }
  period: { kind: string; year?: number }
  onPickYear: (year: number) => void
}) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const years = data.summary.spending_by_year
  const base = data.summary.base_currency
  const kfmt = makeAxisFormatter(LOCALE_TAG[locale], base)

  const complete = years.filter((y) => !y.partial)
  const average = complete.length >= 2
    ? complete.reduce((s, y) => s + y.spending_base, 0) / complete.length
    : null

  const chartData = years.map((y) => ({
    year: String(y.year),
    spending: y.spending_base,
    partial: y.partial,
  }))
  const anyPartial = years.some((y) => y.partial)
  const selected = period.kind === 'year' ? period.year : undefined

  return (
    <section className="titanium-panel rounded-2xl p-4 space-y-3">
      <h2 className="text-xs uppercase tracking-widest text-muted font-semibold flex items-center gap-2">
        <Activity size={13} /> {t('gastos.byYear')}
      </h2>
      {years.length === 0 ? (
        <p className="text-xs text-muted py-10 text-center">{t('gastos.emptyTitle')}</p>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                {/* Hatch: the visual grammar for "this bar is not comparable". */}
                <pattern id="partialYear" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="6" height="6" fill={EXPENSE} fillOpacity={0.22} />
                  <line x1="0" y1="0" x2="0" y2="6" stroke={EXPENSE} strokeWidth="2.5" strokeOpacity={0.85} />
                </pattern>
              </defs>
              <CartesianGrid stroke={GRID_STROKE} vertical={false} />
              <XAxis dataKey="year" tick={AXIS_TICK} />
              <YAxis tick={AXIS_TICK} tickFormatter={kfmt} width={46} />
              <Tooltip
                contentStyle={CHART_TOOLTIP}
                labelStyle={CHART_TOOLTIP_LABEL}
                formatter={(value) => [formatCurrency(Number(value), locale, base), t('gastos.outflow.spending')]}
              />
              {average != null && (
                <ReferenceLine
                  y={average}
                  stroke="rgba(255,255,255,0.45)"
                  strokeDasharray="4 4"
                  label={{ value: t('gastos.average'), fill: 'rgba(255,255,255,0.5)', fontSize: 10, position: 'insideTopRight' }}
                />
              )}
              <Bar dataKey="spending" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                {chartData.map((d) => (
                  <Cell
                    key={d.year}
                    cursor="pointer"
                    onClick={() => onPickYear(Number(d.year))}
                    fill={d.partial ? 'url(#partialYear)' : EXPENSE}
                    fillOpacity={selected != null && String(selected) !== d.year ? 0.45 : 1}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          {anyPartial && (
            <p className="text-[11px] text-warning leading-snug">
              {t('gastos.hatchedMeans', {
                years: years.filter((y) => y.partial).map((y) => y.year).join(', '),
              })}
            </p>
          )}
          {average == null && years.length > 0 && (
            <p className="text-[11px] text-muted leading-snug">{t('gastos.noAverageYet')}</p>
          )}
        </>
      )}
    </section>
  )
}
