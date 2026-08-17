'use client'

import { useMemo } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Download, Upload } from 'lucide-react'
import { DemoBadge } from '@/shared/components/DemoBadge'
import { DemoModeHint } from '@/shared/components/DemoModeHint'
import { formatCurrency } from '@/lib/format/currency'
import { categoryLabel } from '../lib/financeCategoryLabels'
import { demoFinances } from './data'
import { computeDemoSummary } from './summary'
import type { Locale } from '@/i18n/config'

const CURRENCY = 'USD'

/**
 * The demo Finanzas view (demo-mode epic, PRP 06) — the epic's highest-
 * risk surface, so it gets the strongest disclosure treatment in the app
 * (the block-variant `<DemoBadge>` at the very top, not a small chip) and
 * the narrowest interaction surface of any demo tree in this epic:
 * read-only, computed once from a deterministic in-memory ledger, no
 * store, nothing to persist, nothing to reset.
 *
 * Deliberately simpler than the real 8-tab Finanzas page (resumen/gastos/
 * movimientos/documentos/balance/inversiones/cierres/recurrentes): a
 * single summary — KPIs, a 6-month income/expense comparison, account
 * balances, category breakdown, recent movements, recurring charges.
 * No runway, no period picker, no year-over-year comparison, no debt
 * payoff projection — reusing the real `FinanceSummary` shape isn't
 * possible (it's computed server-side, not an importable pure function;
 * see `summary.ts`'s header comment) and hand-fabricating those specific
 * numbers would be exactly the "invented precision" this surface most
 * needs to avoid. Export and statement upload aren't guarded here — they
 * simply don't exist in this tree, the same "don't render it" resolution
 * PRP 05 used for the Calendar's connection-status chrome.
 */
export function DemoFinanzas() {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale

  const { accounts, movements, recurring } = useMemo(() => demoFinances(locale), [locale])
  const summary = useMemo(() => computeDemoSummary(movements, locale), [movements, locale])
  const recentMovements = useMemo(() => [...movements].reverse().slice(0, 20), [movements])

  const maxMonthValue = Math.max(1, ...summary.months.flatMap((m) => [m.income, m.expense]))
  const fmt = (amount: number) => formatCurrency(amount, locale, CURRENCY)

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <DemoBadge variant="block" />
      <DemoModeHint className="text-xs text-muted" />

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled title={t('demo.exportDisabled')} className="nav-item flex items-center gap-1.5 px-3 py-1.5 text-xs opacity-50">
          <Download className="size-3.5" /> {t('export')}
        </button>
        <button type="button" disabled title={t('demo.uploadDisabled')} className="nav-item flex items-center gap-1.5 px-3 py-1.5 text-xs opacity-50">
          <Upload className="size-3.5" /> {t('demo.uploadStatement')}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="solid-card p-4">
          <p className="text-xs text-muted">{t('kpi.income')}</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-success">{fmt(summary.totalIncome)}</p>
        </div>
        <div className="solid-card p-4">
          <p className="text-xs text-muted">{t('kpi.expenses')}</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-error">{fmt(summary.totalExpense)}</p>
        </div>
        <div className="solid-card p-4">
          <p className="text-xs text-muted">{t('demo.net')}</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${summary.net >= 0 ? 'text-success' : 'text-error'}`}>{fmt(summary.net)}</p>
        </div>
      </div>

      <div className="solid-card p-4">
        <h2 className="mb-3 text-sm font-semibold">{t('chart.incomeVsExpenses')}</h2>
        <div className="flex items-end gap-3 overflow-x-auto pb-1">
          {summary.months.map((month) => (
            <div key={month.key} className="flex flex-col items-center gap-1">
              <div className="flex h-32 items-end gap-1">
                <div className="w-3 rounded-t bg-success/70" style={{ height: `${(month.income / maxMonthValue) * 100}%` }} title={fmt(month.income)} />
                <div className="w-3 rounded-t bg-error/70" style={{ height: `${(month.expense / maxMonthValue) * 100}%` }} title={fmt(month.expense)} />
              </div>
              <span className="text-[10px] text-muted">{month.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="solid-card p-4">
          <h2 className="mb-3 text-sm font-semibold">{t('rail.balance')}</h2>
          <div className="flex flex-col gap-2">
            {accounts.map((account) => (
              <div key={account.id} className="flex items-center justify-between text-sm">
                <span>{account.name}</span>
                <span className={`tabular-nums ${account.isLiability ? 'text-error' : ''}`}>
                  {fmt(account.isLiability ? -account.balance : account.balance)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="solid-card p-4">
          <h2 className="mb-3 text-sm font-semibold">{t('rail.gastos')}</h2>
          <div className="flex flex-col gap-2">
            {summary.categoryTotals.slice(0, 8).map((c) => (
              <div key={c.category} className="flex items-center justify-between text-sm">
                <span>{categoryLabel(c.category, t)}</span>
                <span className="tabular-nums">{fmt(c.total)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="solid-card p-4">
        <h2 className="mb-3 text-sm font-semibold">{t('recurring.title')}</h2>
        <div className="flex flex-col gap-2">
          {recurring.map((r) => (
            <div key={r.id} className="flex items-center justify-between text-sm">
              <span>{r.name}</span>
              <span className="tabular-nums text-error">{fmt(-r.amount)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="solid-card p-4">
        <h2 className="mb-3 text-sm font-semibold">{t('rail.movimientos')}</h2>
        <div className="flex flex-col divide-y divide-border-subtle">
          {recentMovements.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="text-xs text-muted">{new Date(m.date).toLocaleDateString(locale)}</span>
              <span className="flex-1 truncate">
                {m.type === 'ingreso' ? t('incomeCategory', { category: categoryLabel(m.category, t) }) : categoryLabel(m.category, t)}
              </span>
              <span className={`shrink-0 tabular-nums ${m.amount >= 0 ? 'text-success' : ''}`}>{fmt(m.amount)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
