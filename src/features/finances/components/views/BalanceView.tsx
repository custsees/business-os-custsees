'use client'

import { useTranslations, useLocale } from 'next-intl'
import { Landmark } from 'lucide-react'
import { accountColor } from '../../lib/financeColors'
import { InfoTip } from '../InfoTip'
import { SECTION_TITLE, EmptyHint, fmt, fmtDate } from './shared'
import type { Locale } from '@/i18n/config'
import { LIABILITY_KINDS, type FinanceAccount, type FinancesPayload, type SnapshotBalance } from '../../types/finances'

/**
 * What the family HAS and OWES, as of the latest close.
 *
 * Debts and investments cards mount here in PRP 06; the API already returns
 * `summary.debts` / `summary.investments` (PRP 02).
 */
export function BalanceView({ data }: { data: FinancesPayload }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const latest = data.snapshots[0] ?? null

  return (
    <section className="titanium-panel rounded-2xl p-4 space-y-3">
      <h2 className={SECTION_TITLE}>
        <Landmark size={13} /> {t('accountsSnapshot', { date: latest ? fmtDate(latest.snapshot_date, locale) : '—' })}
      </h2>
      {latest
        ? <AccountBalances balances={latest.balances} accounts={data.accounts} />
        : <EmptyHint title={t('noClosesYet')} body={t('noClosesYetBody')} />}
    </section>
  )
}

function AccountBalances({ balances, accounts }: { balances: SnapshotBalance[]; accounts: FinanceAccount[] }) {
  const t = useTranslations('finances')
  const locale = useLocale() as Locale
  const kindByName = new Map(accounts.map((a) => [a.name, a.kind]))
  const isLiability = (name: string) =>
    (LIABILITY_KINDS as readonly string[]).includes(kindByName.get(name) ?? '')

  // Debts are split out and signed. The pre-rail page listed a mortgage in the
  // same column as a chequing account, so a 1.8M home loan read as 1.8M you
  // HAVE. That was survivable buried in a long scroll; in a view called
  // "Balance" it is the headline, and it is the opposite of the truth.
  const debts = balances.filter((b) => isLiability(b.account))
  const receivables = balances.filter((b) => kindByName.get(b.account) === 'por_cobrar')
  const liquid = balances.filter(
    (b) => !isLiability(b.account) && kindByName.get(b.account) !== 'por_cobrar',
  )

  const Row = ({ b, owed = false }: { b: SnapshotBalance; owed?: boolean }) => (
    <div className="flex items-center gap-2 text-sm py-1 border-b border-border-subtle last:border-0">
      <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: accountColor(b.account) }} />
      <span className="text-foreground/80 flex-1 min-w-0 truncate">{b.account}</span>
      <span className={`tabular-nums font-medium shrink-0 ${owed ? 'text-error' : ''}`}>
        {owed ? '−' : ''}{fmt(b.balance, locale, b.currency)} <span className="text-[10px] text-muted">{b.currency}</span>
      </span>
    </div>
  )

  const GroupTitle = ({ children }: { children: React.ReactNode }) => (
    <p className="text-[10px] uppercase tracking-widest text-muted font-semibold pt-1 flex items-center gap-1">
      {children}
    </p>
  )

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
      <div>{liquid.map((b) => <Row key={b.account} b={b} />)}</div>
      <div>
        {receivables.length > 0 && (
          <>
            <GroupTitle>
              {t('receivablesNonLiquid')} <InfoTip text={t('edu.receivables')} label={t('whatIsReceivables')} />
            </GroupTitle>
            {receivables.map((b) => <Row key={b.account} b={b} />)}
          </>
        )}
        {debts.length > 0 && (
          <>
            <GroupTitle>{t('debtsOwed')}</GroupTitle>
            {debts.map((b) => <Row key={b.account} b={b} owed />)}
          </>
        )}
      </div>
    </div>
  )
}
