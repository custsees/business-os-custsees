'use client'

import { useTranslations, useLocale } from 'next-intl'
import { SECTION_TITLE, EmptyHint, fmt, fmtDate } from './shared'
import type { Locale } from '@/i18n/config'
import type { FinanceSnapshot, FinancesPayload } from '../../types/finances'

/** Monthly closes — the only rows carrying real balances. */
export function CierresView({ data }: { data: FinancesPayload }) {
  const t = useTranslations('finances')
  return (
    <section className="titanium-panel rounded-2xl p-4 space-y-3">
      <h2 className={SECTION_TITLE}>{t('closesTitle')}</h2>
      {data.snapshots.length === 0
        ? <EmptyHint title={t('noClosesYet')} body={t('noClosesYetBody')} />
        : (
          // No slice here. The old page capped this at 6 because the section
          // was competing for scroll space with everything else; in its own
          // view that cap would just hide history. The payload already caps at
          // 24 server-side.
          <div className="space-y-2">
            {data.snapshots.map((s) => <SnapshotRow key={s.id} snapshot={s} />)}
          </div>
        )}
    </section>
  )
}

function SnapshotRow({ snapshot }: { snapshot: FinanceSnapshot }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  return (
    <div className="flex items-center gap-3 text-sm py-1.5 border-b border-border-subtle last:border-0">
      <span className="text-[11px] text-muted tabular-nums w-14 shrink-0">{fmtDate(snapshot.snapshot_date, locale)}</span>
      <span className="flex-1 min-w-0 truncate text-foreground/85">
        {t('liquidNetWorth', {
          liquid: snapshot.liquid_base != null ? fmt(snapshot.liquid_base, locale, snapshot.base_currency) : '—',
          netWorth: snapshot.net_worth_base != null ? fmt(snapshot.net_worth_base, locale, snapshot.base_currency) : '—',
        })}
        {snapshot.notes && <span className="text-muted"> · {snapshot.notes}</span>}
      </span>
      {snapshot.delta_liquid_base != null && (
        <span className={`tabular-nums text-xs shrink-0 ${snapshot.delta_liquid_base >= 0 ? 'text-success' : 'text-error'}`}>
          {snapshot.delta_liquid_base >= 0 ? '+' : ''}{fmt(snapshot.delta_liquid_base, locale, snapshot.base_currency)}
        </span>
      )}
    </div>
  )
}
