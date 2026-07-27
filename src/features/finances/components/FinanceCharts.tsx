'use client'

import { useMemo } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts'
import { Activity } from 'lucide-react'
import { formatCurrency } from '@/lib/format/currency'
import { formatDate } from '@/lib/format/date'
import { LOCALE_TAG, type Locale } from '@/i18n/config'
import type { FinanceAccount, FinanceSnapshot, SeriesPoint } from '../types/finances'
import { LIABILITY_KINDS } from '../types/finances'
import { normalizeFx, toBase } from '../lib/fx'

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
