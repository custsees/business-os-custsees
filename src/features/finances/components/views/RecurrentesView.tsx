'use client'

import { useTranslations, useLocale } from 'next-intl'
import { accountColor } from '../../lib/financeColors'
import { categoryLabel } from '../../lib/financeCategoryLabels'
import { formatDate } from '@/lib/format/date'
import { fmt } from './shared'
import type { Locale } from '@/i18n/config'
import type { FinanceAccount, FinanceRecurring, FinancesPayload } from '../../types/finances'

/**
 * Fixed charges — what used to live at `/finanzas/cobros`, a sibling route
 * whose only entry point was a link buried in the page header. Same content,
 * now reachable from the rail like everything else.
 */
export function RecurrentesView({ data }: { data: FinancesPayload }) {
  const t = useTranslations('finances.recurring')
  const locale = useLocale() as Locale
  const { recurring, accounts, summary } = data
  // Sorted by ANNUAL cost, not by charge day. "$299/mo" does not land;
  // "$3,588/yr" does, and the ordering is what makes the expensive habit
  // obvious instead of whatever happens to be billed on the 1st.
  const annualCost = (r: FinanceRecurring) => (r.periodicity === 'anual' ? r.amount : r.amount * 12)
  const monthly = recurring
    .filter((r) => r.periodicity === 'mensual')
    .sort((a, b) => annualCost(b) - annualCost(a))
  const annual = recurring
    .filter((r) => r.periodicity === 'anual')
    .sort((a, b) => annualCost(b) - annualCost(a))
  const yearlyTotal = recurring.reduce((sum, r) => sum + annualCost(r), 0)

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <p className="text-xs text-muted max-w-lg">{t('subtitle')}</p>
        <div className="text-right shrink-0">
          <p className="text-[10px] uppercase tracking-widest text-muted font-semibold">{t('totalMonthly')}</p>
          <p className="text-xl font-bold tabular-nums">
            {fmt(summary.recurring_monthly_base, locale, summary.base_currency)}
          </p>
          <p className="text-[10px] text-muted">{t('monthlyProrated')}</p>
          {/* The number that actually changes behaviour. */}
          <p className="text-[11px] text-warning mt-1 tabular-nums">
            {t('perYear', { amount: fmt(yearlyTotal, locale, summary.base_currency) })}
          </p>
        </div>
      </div>

      {!recurring.length ? (
        <div className="rounded-xl border border-dashed border-border-subtle p-4">
          <p className="text-sm font-medium text-foreground/80">{t('noneYet')}</p>
          <p className="text-xs text-muted mt-1">{t('noneYetBody')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="titanium-panel rounded-2xl p-4 space-y-3">
            <h2 className="text-xs uppercase tracking-widest text-muted font-semibold">{t('monthly')}</h2>
            <RecurringList items={monthly} accounts={accounts} />
          </section>
          <section className="titanium-panel rounded-2xl p-4 space-y-3">
            <h2 className="text-xs uppercase tracking-widest text-muted font-semibold">{t('annual')}</h2>
            {annual.length ? <RecurringList items={annual} accounts={accounts} />
              : <p className="text-xs text-muted">{t('noAnnual')}</p>}
          </section>
        </div>
      )}
    </div>
  )
}

function RecurringList({ items, accounts }: { items: FinanceRecurring[]; accounts: FinanceAccount[] }) {
  const t = useTranslations('finances.recurring')
  const tFinances = useTranslations('finances')
  const locale = useLocale() as Locale
  const nameById = new Map(accounts.map((a) => [a.id, a.name]))
  return (
    <div className="space-y-1">
      {items.map((r) => {
        const acct = r.account_id ? nameById.get(r.account_id) : null
        return (
          <div key={r.id} className="flex items-center gap-2.5 text-sm py-1.5 border-b border-border-subtle last:border-0">
            <span className="text-[11px] text-muted tabular-nums w-14 shrink-0 text-center">
              {r.periodicity === 'anual' && r.charge_month
                ? `${r.charge_day} ${formatDate(new Date(2000, r.charge_month - 1, 1), locale, { month: 'short' })}`
                : t('dayOfMonth', { day: r.charge_day })}
            </span>
            {acct && <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: accountColor(acct) }} />}
            <span className="flex-1 min-w-0 truncate text-foreground/85">
              {r.name}
              <span className="text-[10px] text-muted"> · {categoryLabel(r.category, tFinances)}</span>
            </span>
            <span className="tabular-nums font-medium shrink-0 text-right">
              {fmt(r.amount, locale, r.currency)} <span className="text-[10px] text-muted">{r.currency}</span>
              <span className="block text-[10px] text-muted">
                {t('annualized', { amount: fmt(r.periodicity === 'anual' ? r.amount : r.amount * 12, locale, r.currency) })}
              </span>
            </span>
          </div>
        )
      })}
    </div>
  )
}
