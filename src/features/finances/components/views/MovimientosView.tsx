'use client'

import { useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import {
  Wallet, TrendingDown, TrendingUp, HandCoins, ArrowLeftRight, RefreshCw,
  FileText, Download,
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

type Source = 'all' | 'imported' | 'captured'

export function MovimientosView({ data, range, onGoToDocuments }: {
  data: FinancesPayload
  range: FinanceRange
  onGoToDocuments?: (documentId: string) => void
}) {
  const t = useTranslations('finances')
  const [source, setSource] = useState<Source>('all')

  // An import silently moves net worth, category totals and the curve, so the
  // two provenance stories — a number the human dictated vs. one a model read
  // off a PDF — have to be separable when something looks wrong.
  const filtered = data.movements.filter((m) =>
    source === 'all' ? true
      : source === 'imported' ? !!m.source_document_id
        : !m.source_document_id,
  )

  return (
    <section className="titanium-panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className={SECTION_TITLE}>{t('movementsLast', { range: t(`ranges.${RANGE_WORD[range]}`) })}</h2>
        <div className="flex items-center gap-2">
          <div className="flex gap-0.5 rounded-lg bg-card p-0.5">
            {(['all', 'imported', 'captured'] as Source[]).map((s) => (
              <button
                key={s}
                onClick={() => setSource(s)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  source === s ? 'bg-primary/20 text-primary' : 'text-muted hover:text-foreground'
                }`}
              >
                {t(`sourceFilter.${s}`)}
              </button>
            ))}
          </div>
          <ExportButton range={range} source={source} />
        </div>
      </div>
      <MovementsList movements={filtered} onGoToDocuments={onGoToDocuments} />
    </section>
  )
}

/**
 * CSV of the current range and filter. Financial records with no export is
 * lock-in on the family's own data — and it's the cheapest trust-builder here.
 */
function ExportButton({ range, source }: { range: FinanceRange; source: Source }) {
  const t = useTranslations('finances')
  const href = `/api/finanzas/export?range=${range}${source !== 'all' ? `&source=${source}` : ''}`
  return (
    <a
      href={href}
      download
      className="nav-item text-[11px] border border-border-subtle px-2.5 py-1 rounded-lg"
      title={t('exportHint')}
    >
      <Download size={12} /> {t('export')}
    </a>
  )
}

function MovementsList({ movements, onGoToDocuments }: {
  movements: FinanceMovement[]
  onGoToDocuments?: (documentId: string) => void
}) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  if (!movements.length) return <EmptyHint title={t('noMovementsInRange')} body={t('noMovementsInRangeBody')} />
  return (
    <div className="space-y-1">
      {movements.slice(0, 200).map((m) => {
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
              {/* Where this row came from. Clickable when it came from a
                  statement, so "where did this come from?" is one click and
                  the original PDF is one more. */}
              {m.source_document_id && (
                <button
                  type="button"
                  onClick={() => onGoToDocuments?.(m.source_document_id!)}
                  className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/20"
                  title={t('fromStatementHint')}
                >
                  <FileText size={9} /> {t('fromStatement')}
                </button>
              )}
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
