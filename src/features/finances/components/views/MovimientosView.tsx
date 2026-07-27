'use client'

import { useTranslations, useLocale } from 'next-intl'
import {
  Wallet, TrendingDown, TrendingUp, HandCoins, ArrowLeftRight, RefreshCw,
} from 'lucide-react'
import { accountColor } from '../../lib/financeColors'
import { categoryLabel } from '../../lib/financeCategoryLabels'
import { SECTION_TITLE, EmptyHint, fmt, fmtDate } from './shared'
import type { Locale } from '@/i18n/config'
import type { FinanceMovement, FinanceRange, FinancesPayload } from '../../types/finances'

/** `label` is a suffix into finances.movementType.* — not literal text. */
const MOVEMENT_META: Record<string, { label: string; icon: typeof Wallet; tone: string }> = {
  gasto: { label: 'expense', icon: TrendingDown, tone: 'text-error' },
  ingreso: { label: 'income', icon: TrendingUp, tone: 'text-success' },
  transferencia: { label: 'transfer', icon: ArrowLeftRight, tone: 'text-muted' },
  prestamo: { label: 'loan', icon: HandCoins, tone: 'text-warning' },
  pago_deuda: { label: 'debtPayment', icon: HandCoins, tone: 'text-success' },
  ajuste: { label: 'adjustment', icon: RefreshCw, tone: 'text-muted' },
}

const RANGE_WORD: Record<FinanceRange, string> = {
  '30d': 'days30', '3m': 'months3', '6m': 'months6', '12m': 'months12',
}

export function MovimientosView({ data, range }: { data: FinancesPayload; range: FinanceRange }) {
  const t = useTranslations('finances')
  return (
    <section className="titanium-panel rounded-2xl p-4 space-y-3">
      <h2 className={SECTION_TITLE}>{t('movementsLast', { range: t(`ranges.${RANGE_WORD[range]}`) })}</h2>
      <MovementsList movements={data.movements} />
    </section>
  )
}

function MovementsList({ movements }: { movements: FinanceMovement[] }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  if (!movements.length) return <EmptyHint title={t('noMovementsInRange')} body={t('noMovementsInRangeBody')} />
  return (
    <div className="space-y-1">
      {/* Cap kept from the pre-rail page on purpose: PRP 05 is a MOVE, and
          filtering/search for this view is PRP 06's scope. */}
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
