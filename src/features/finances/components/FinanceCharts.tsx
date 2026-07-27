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
import type { SeriesPoint } from '../types/finances'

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
