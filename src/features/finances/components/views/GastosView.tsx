'use client'

import { useMemo, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import {
  ChevronRight, ChevronLeft, ArrowUpDown, TrendingDown, HandCoins,
  ArrowLeftRight, Tag, Download, Search,
} from 'lucide-react'
import { categoryColor } from '../../lib/financeColors'
import { categoryLabel } from '../../lib/financeCategoryLabels'
import { periodToQuery, type FinancePeriod } from '../../lib/period-client'
import { CategoryDonut, YearComparison } from '../FinanceCharts'
import { MovementsList, CategoryRuleModal } from './MovimientosView'
import { SECTION_TITLE, EmptyHint, fmt } from './shared'
import type { Locale } from '@/i18n/config'
import type { FinanceMovement, FinancesPayload, CategoryTotal } from '../../types/finances'

/**
 * "Where did the money go this year" (PRP 23) — the Chase-style pair: a total,
 * a category table with percent-of-total, and a donut, over a CALENDAR period.
 *
 * Three things this view refuses to do, each because the pretty version is
 * misleading rather than merely imperfect:
 *
 *  1. **It never sums the three kinds of outflow.** Spending, debt payments and
 *     transfers sit side by side. Adding a card PAYMENT to the purchases that
 *     card made counts the same money twice, and in this household 94% of what
 *     leaves is debt payment — a "total spending" that swallows it describes
 *     something nobody asked about.
 *  2. **It never draws a partial period as a complete one.** A year with two
 *     weeks of data next to a full one reads as an explosion in spending.
 *  3. **It never hides `otros`.** A donut whose biggest slice is "other" has
 *     failed at its one job; the honest move is to say so and offer the fix.
 */

type SortKey = 'amount' | 'category'
/** Below this share, a slice is noise on a donut but still a row in the table. */
const DONUT_MIN_SHARE = 0.02

export function GastosView({
  data, period, onPeriodChange, accountFilter, onAccountFilterChange, onChanged,
}: {
  data: FinancesPayload
  period: FinancePeriod
  onPeriodChange: (p: FinancePeriod) => void
  accountFilter: string[]
  onAccountFilterChange: (ids: string[]) => void
  onChanged?: () => void
}) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const { summary, accounts } = data
  const base = summary.base_currency
  const [sort, setSort] = useState<SortKey>('amount')
  const [drill, setDrill] = useState<string | null>(null)

  const total = summary.burn_range_base
  const rows = useMemo(() => buildRows(summary.burn_by_category, summary.burn_by_category_prev, sort),
    [summary.burn_by_category, summary.burn_by_category_prev, sort])

  if (drill) {
    return (
      <CategoryDrilldown
        category={drill}
        data={data}
        onBack={() => setDrill(null)}
        onChanged={onChanged}
      />
    )
  }

  return (
    <div className="space-y-5">
      <AccountFilter
        accounts={accounts}
        selected={accountFilter}
        onChange={onAccountFilterChange}
      />

      <OutflowBand summary={summary} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.4fr]">
        <YearComparison
          data={data}
          period={period}
          onPickYear={(year) => onPeriodChange({ kind: 'year', year })}
        />

        <section className="titanium-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className={SECTION_TITLE}>
              <TrendingDown size={13} className="text-error" /> {t('gastos.byCategory')}
            </h2>
            <ExportButton period={period} accounts={accountFilter} />
          </div>

          {total <= 0 ? (
            <EmptyHint title={t('gastos.emptyTitle')} body={t('gastos.emptyBody')} />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.5fr_1fr] md:items-start">
              <CategoryTable
                rows={rows}
                total={total}
                base={base}
                sort={sort}
                onSort={setSort}
                onDrill={setDrill}
              />
              <CategoryDonut rows={rows} total={total} base={base} minShare={DONUT_MIN_SHARE} />
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

// ─── The outflow band ────────────────────────────────────────────────────────

/**
 * Three figures, three kinds of money leaving, never summed. The `+` signs a
 * reader expects between them are deliberately absent, and the copy under the
 * band says why.
 */
function OutflowBand({ summary }: { summary: FinancesPayload['summary'] }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const base = summary.base_currency
  const cov = summary.coverage
  const items = [
    { key: 'spending', value: summary.burn_range_base, icon: TrendingDown, tone: 'text-error' },
    { key: 'debt', value: summary.debt_payments_range_base, icon: HandCoins, tone: 'text-warning' },
    { key: 'transfers', value: summary.transfers_range_base, icon: ArrowLeftRight, tone: 'text-muted' },
  ] as const

  return (
    <section className="titanium-panel rounded-2xl p-4 space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {items.map(({ key, value, icon: Icon, tone }) => (
          <div key={key}>
            <p className="text-[10px] uppercase tracking-widest text-muted font-semibold flex items-center gap-1.5">
              <Icon size={12} className={tone} /> {t(`gastos.outflow.${key}`)}
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{fmt(value, locale, base)}</p>
            <p className="text-[11px] text-muted leading-snug mt-0.5">{t(`gastos.outflowHint.${key}`)}</p>
          </div>
        ))}
      </div>
      {/* "Spent so far", Chase's own wording, whenever the period isn't done. */}
      {cov.partial && (
        <p className="text-[11px] text-warning leading-snug border-t border-border-subtle pt-2">
          {t('gastos.partialPeriod', {
            from: cov.covered_from,
            to: cov.covered_to,
            covered: cov.covered_days,
            total: cov.period_days,
          })}
        </p>
      )}
      <p className="text-[11px] text-muted leading-snug">{t('gastos.neverSummed')}</p>
    </section>
  )
}

// ─── The category table ──────────────────────────────────────────────────────

export interface CategoryRow {
  category: string
  total: number
  count: number
  prev: number | null
  /** Share of the SPENDING total (not of every outflow). */
  share: number
}

function buildRows(current: CategoryTotal[], prev: CategoryTotal[], sort: SortKey): CategoryRow[] {
  const total = current.reduce((s, c) => s + c.total_base, 0)
  const prevByKey = new Map(prev.map((p) => [p.category, p.total_base]))
  const rows: CategoryRow[] = current.map((c) => ({
    category: c.category,
    total: c.total_base,
    count: c.count,
    prev: prevByKey.has(c.category) ? prevByKey.get(c.category)! : null,
    // Computed from UNROUNDED values; the column is rounded only for display,
    // so it can read 99% or 101% rather than being normalized to exactly 100
    // and hiding that something is missing.
    share: total > 0 ? c.total_base / total : 0,
  }))
  rows.sort((a, b) => (sort === 'amount'
    ? b.total - a.total
    : a.category.localeCompare(b.category)))
  // `otros` always last, whatever the sort: it isn't a category, it's the
  // absence of one, and letting it top the list buries the real answers.
  return [...rows.filter((r) => r.category !== 'otros'), ...rows.filter((r) => r.category === 'otros')]
}

function CategoryTable({ rows, total, base, sort, onSort, onDrill }: {
  rows: CategoryRow[]
  total: number
  base: string
  sort: SortKey
  onSort: (s: SortKey) => void
  onDrill: (category: string) => void
}) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const uncategorized = rows.find((r) => r.category === 'otros')

  return (
    <div className="min-w-0">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest text-muted">
              <th className="pb-2 text-left font-semibold">
                <button onClick={() => onSort('category')} className="inline-flex items-center gap-1 hover:text-foreground">
                  {t('gastos.colCategory')}
                  {sort === 'category' && <ArrowUpDown size={10} />}
                </button>
              </th>
              <th className="pb-2 text-right font-semibold">
                <button onClick={() => onSort('amount')} className="inline-flex items-center gap-1 hover:text-foreground">
                  {t('gastos.colAmount')}
                  {sort === 'amount' && <ArrowUpDown size={10} />}
                </button>
              </th>
              <th className="pb-2 text-right font-semibold">{t('gastos.colPercent')}</th>
              <th className="pb-2 text-right font-semibold hidden sm:table-cell">{t('gastos.colVsPrev')}</th>
              <th className="pb-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.category}
                onClick={() => onDrill(r.category)}
                className="border-t border-border-subtle cursor-pointer hover:bg-card/60"
              >
                <td className="py-2 pr-2">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: categoryColor(r.category) }} />
                    <span className="truncate">{categoryLabel(r.category, t)}</span>
                    <span className="text-[10px] text-muted shrink-0">{r.count}</span>
                  </span>
                </td>
                <td className="py-2 text-right tabular-nums">{fmt(r.total, locale, base)}</td>
                <td className="py-2 text-right tabular-nums text-muted">{Math.round(r.share * 100)}%</td>
                <td className="py-2 text-right tabular-nums hidden sm:table-cell">
                  <Delta row={r} />
                </td>
                <td className="py-2 pl-1 text-muted"><ChevronRight size={13} /></td>
              </tr>
            ))}
            <tr className="border-t border-border">
              <td className="py-2 font-semibold">{t('gastos.colTotal')}</td>
              <td className="py-2 text-right font-semibold tabular-nums">{fmt(total, locale, base)}</td>
              <td colSpan={3} />
            </tr>
          </tbody>
        </table>
      </div>

      {/* A third of the money in "other" means the categories below it aren't
          yet describing anything. Say it, and point at the fix. */}
      {uncategorized && uncategorized.share > 1 / 3 && (
        <p className="mt-3 text-[11px] text-warning leading-snug">
          {t('gastos.mostlyUncategorized', { pct: Math.round(uncategorized.share * 100) })}
        </p>
      )}
    </div>
  )
}

function Delta({ row }: { row: CategoryRow }) {
  const t = useTranslations('finances')
  // A category that didn't exist before is "new", never +∞%.
  if (row.prev == null) return <span className="text-[10px] text-muted">{t('gastos.new')}</span>
  if (row.prev === 0) return <span className="text-[10px] text-muted">—</span>
  const change = (row.total - row.prev) / row.prev
  const pct = Math.round(change * 100)
  if (pct === 0) return <span className="text-[10px] text-muted">—</span>
  return (
    <span className={`text-[11px] ${pct > 0 ? 'text-error' : 'text-success'}`}>
      {pct > 0 ? '+' : ''}{pct}%
    </span>
  )
}

// ─── Drill-down ──────────────────────────────────────────────────────────────

function CategoryDrilldown({ category, data, onBack, onChanged }: {
  category: string
  data: FinancesPayload
  onBack: () => void
  onChanged?: () => void
}) {
  const t = useTranslations('finances')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<FinanceMovement | null>(null)

  const movements = data.movements.filter((m) => {
    if (m.type !== 'gasto' || m.is_correction) return false
    if ((m.category ?? 'otros') !== category) return false
    if (!query.trim()) return true
    const q = query.trim().toLowerCase()
    return (m.note ?? '').toLowerCase().includes(q)
      || (m.account_name ?? '').toLowerCase().includes(q)
  })

  return (
    <section className="titanium-panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button onClick={onBack} className="nav-item text-xs border border-border-subtle px-2.5 py-1 rounded-lg">
          <ChevronLeft size={13} /> {t('gastos.back')}
        </button>
        <h2 className={SECTION_TITLE}>
          <Tag size={13} /> {categoryLabel(category, t)}
        </h2>
        <label className="flex items-center gap-1.5 rounded-lg border border-border-subtle px-2 py-1">
          <Search size={12} className="text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('gastos.searchPlaceholder')}
            className="w-32 bg-transparent text-[11px] outline-none placeholder:text-muted sm:w-44"
          />
        </label>
      </div>
      <MovementsList movements={movements} onEditCategory={setEditing} />
      {/* The SAME modal Movimientos uses: correcting from here writes the same
          permanent merchant rule, so the fix works wherever you noticed it. */}
      <CategoryRuleModal movement={editing} onClose={() => setEditing(null)} onSaved={onChanged} />
    </section>
  )
}

// ─── Account filter ──────────────────────────────────────────────────────────

function AccountFilter({ accounts, selected, onChange }: {
  accounts: FinancesPayload['accounts']
  selected: string[]
  onChange: (ids: string[]) => void
}) {
  const t = useTranslations('finances')
  const active = new Set(selected)
  const toggle = (id: string) => {
    const next = new Set(active)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onChange([...next])
  }
  if (accounts.length < 2) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        onClick={() => onChange([])}
        className={`rounded-lg border px-2 py-1 text-[11px] transition-colors ${
          selected.length === 0 ? 'border-primary text-primary bg-primary/10' : 'border-border-subtle text-muted hover:text-foreground'
        }`}
      >
        {t('gastos.allAccounts')}
      </button>
      {accounts.filter((a) => a.is_active).map((a) => (
        <button
          key={a.id}
          onClick={() => toggle(a.id)}
          className={`rounded-lg border px-2 py-1 text-[11px] transition-colors ${
            active.has(a.id) ? 'border-primary text-primary bg-primary/10' : 'border-border-subtle text-muted hover:text-foreground'
          }`}
        >
          {a.name}
        </button>
      ))}
    </div>
  )
}

/** CSV of exactly what's on screen — same period, same accounts. */
function ExportButton({ period, accounts }: { period: FinancePeriod; accounts: string[] }) {
  const t = useTranslations('finances')
  const href = `/api/finanzas/export?${periodToQuery(period)}${
    accounts.length ? `&accounts=${accounts.join(',')}` : ''
  }`
  return (
    <a href={href} download className="nav-item text-[11px] border border-border-subtle px-2.5 py-1 rounded-lg" title={t('exportHint')}>
      <Download size={12} /> {t('export')}
    </a>
  )
}
