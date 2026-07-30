'use client'

import { useTranslations, useLocale } from 'next-intl'
import { CalendarClock } from 'lucide-react'
import { accountColor, subtypeColor } from '../../lib/financeColors'
import { SECTION_TITLE, SummaryCard, EmptyHint, fmt, fmtDate } from './shared'
import type { Locale } from '@/i18n/config'
import type { FinancesPayload, InvestmentSubtype } from '../../types/finances'

/**
 * 401k / HSA / Roth / brokerage / crypto, broken out by subtype (PRP 24).
 *
 * Everything here comes straight from `summary.investments[]` — the same
 * numbers `BalanceView`'s total card already shows, just grouped. Nothing is
 * recomputed: two implementations of "how much is invested" is how the page
 * and the agent start disagreeing.
 *
 * `summary.investments[]` is derived ENTIRELY from the latest close
 * (`add_snapshot`) — there is no live pricing, no holdings math. That's why
 * the close date is printed at the bottom of every render here: a balance
 * with no "as of" reads as today's number, and for something that moves on
 * its own that's a worse lie than an old number that's honestly dated.
 */
export function InversionesView({ data }: { data: FinancesPayload }) {
  const t = useTranslations('finances.investments')
  const tKind = useTranslations('finances.investmentSubtype')
  const locale = useLocale() as Locale
  const { summary, accounts } = data
  const base = summary.base_currency
  const latestClose = data.snapshots[0]?.snapshot_date ?? null

  const investmentAccounts = accounts.filter((a) => a.kind === 'inversion')
  const total = summary.investments.reduce((s, i) => s + i.balance_base, 0)

  // Group by subtype; entries without one fall under 'otro'. Sorted by total
  // descending so the biggest bucket leads, same convention as the category
  // table in Gastos (PRP 23) — except there's no "always last" pin here, since
  // 'otro' in this view means "not yet classified", not "everything else".
  const bySubtype = new Map<InvestmentSubtype, { total: number; accounts: typeof summary.investments }>()
  for (const inv of summary.investments) {
    const key = inv.subtype ?? 'otro'
    const g = bySubtype.get(key) ?? { total: 0, accounts: [] }
    g.total += inv.balance_base
    g.accounts.push(inv)
    bySubtype.set(key, g)
  }
  const groups = [...bySubtype.entries()].sort((a, b) => b[1].total - a[1].total)

  if (summary.investments.length === 0) {
    return (
      <div className="space-y-4">
        <h2 className="text-xs uppercase tracking-widest text-muted font-semibold">{t('total')}</h2>
        {investmentAccounts.length === 0 ? (
          <EmptyHint title={t('noAccounts')} body={t('noAccountsBody')} />
        ) : (
          // The accounts exist — the gap is a missing close, not "nothing to
          // show". Saying "no investments" here would send whoever reads it
          // looking for the bug in the wrong place.
          <EmptyHint title={t('noClose', { n: investmentAccounts.length })} body={t('noCloseBody')} />
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-[10px] uppercase tracking-widest text-muted font-semibold">{t('total')}</p>
          <p className="text-2xl font-bold tabular-nums">{fmt(total, locale, base)}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {groups.map(([subtype, g]) => (
          <SummaryCard
            key={subtype}
            label={tKind(subtype)}
            value={fmt(g.total, locale, base)}
            sub={t('accountCount', { n: g.accounts.length })}
          />
        ))}
      </div>

      <section className="titanium-panel rounded-2xl p-4 space-y-3">
        <h2 className={SECTION_TITLE}>{t('bySubtype')}</h2>
        <div className="space-y-3">
          {groups.map(([subtype, g]) => (
            <div key={subtype}>
              <p className="text-[10px] uppercase tracking-widest text-muted font-semibold pt-1 flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: subtypeColor(subtype) }} />
                {tKind(subtype)}
              </p>
              <div className="space-y-1">
                {[...g.accounts].sort((a, b) => b.balance_base - a.balance_base).map((i) => (
                  <div key={i.account} className="flex items-center gap-2 text-sm py-1 border-b border-border-subtle last:border-0">
                    <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: accountColor(i.account) }} />
                    <span className="text-foreground/80 flex-1 min-w-0 truncate">{i.account}</span>
                    <span className="tabular-nums font-medium shrink-0">{fmt(i.balance_base, locale, base)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {latestClose && (
        <p className="text-[11px] text-muted flex items-center gap-1.5">
          <CalendarClock size={12} /> {t('asOf', { date: fmtDate(latestClose, locale) })}
        </p>
      )}
    </div>
  )
}

