'use client'

import { useTranslations, useLocale } from 'next-intl'
import { Landmark, TrendingDown, PiggyBank } from 'lucide-react'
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
export function BalanceView({ data, showDebts = true }: { data: FinancesPayload; showDebts?: boolean }) {
  const t = useTranslations('finances')
  const tD = useTranslations('finances.debts')
  const locale = useLocale() as Locale
  const latest = data.snapshots[0] ?? null
  const { summary } = data
  const base = summary.base_currency
  const close = summary.latest_close

  const investTotal = summary.investments.reduce((s, i) => s + i.balance_base, 0)

  return (
    <div className="space-y-4">
      {/* Debts and investments. Every figure comes from the API's own
          computation (PRP 02) — nothing is recomputed client-side, because two
          implementations of net worth is how the page and the agent start
          quoting different numbers. */}
      {showDebts && (summary.debts.length > 0 || summary.investments.length > 0 || summary.debt_total_base > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <SummaryCard
            label={tD('netWorth')}
            value={close?.net_worth_base != null ? fmt(close.net_worth_base, locale, base) : '—'}
            tone={close?.net_worth_base != null && close.net_worth_base < 0 ? 'text-error' : undefined}
            sub={tD('netWorthSub')}
          />
          <SummaryCard
            label={tD('debtTotal')}
            value={summary.debt_total_base > 0 ? `−${fmt(summary.debt_total_base, locale, base)}` : fmt(0, locale, base)}
            tone={summary.debt_total_base > 0 ? 'text-error' : undefined}
            sub={tD('debtSub', { n: summary.debts.length })}
          />
          <SummaryCard
            label={tD('investments')}
            value={fmt(investTotal, locale, base)}
            sub={tD('investmentsSub', { n: summary.investments.length })}
          />
        </div>
      )}

      {showDebts && summary.debts.length > 0 && (
        <section className="titanium-panel rounded-2xl p-4 space-y-3">
          <h2 className={SECTION_TITLE}><TrendingDown size={13} className="text-error" /> {tD('debtsTitle')}</h2>
          <div className="space-y-1">
            {summary.debts.map((d) => (
              <div key={d.account} className="flex items-center gap-2 text-sm py-1 border-b border-border-subtle last:border-0">
                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: accountColor(d.account) }} />
                <span className="text-foreground/80 flex-1 min-w-0 truncate">
                  {d.account} <span className="text-[10px] text-muted">· {t(`accountKind.${d.kind}`)}</span>
                </span>
                <span className="tabular-nums font-medium shrink-0 text-error">−{fmt(d.balance_base, locale, base)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {showDebts && summary.investments.length > 0 && (
        <section className="titanium-panel rounded-2xl p-4 space-y-3">
          <h2 className={SECTION_TITLE}><PiggyBank size={13} className="text-success" /> {tD('investmentsTitle')}</h2>
          <div className="space-y-1">
            {summary.investments.map((i) => (
              <div key={i.account} className="flex items-center gap-2 text-sm py-1 border-b border-border-subtle last:border-0">
                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: accountColor(i.account) }} />
                <span className="text-foreground/80 flex-1 min-w-0 truncate">{i.account}</span>
                <span className="tabular-nums font-medium shrink-0">{fmt(i.balance_base, locale, base)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="titanium-panel rounded-2xl p-4 space-y-3">
        <h2 className={SECTION_TITLE}>
          <Landmark size={13} /> {t('accountsSnapshot', { date: latest ? fmtDate(latest.snapshot_date, locale) : '—' })}
        </h2>
        {latest
          ? <AccountBalances balances={latest.balances} accounts={data.accounts} debtsShownAbove={showDebts && summary.debts.length > 0} />
          : <EmptyHint title={t('noClosesYet')} body={t('noClosesYetBody')} />}
      </section>
    </div>
  )
}

function SummaryCard({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="titanium-panel rounded-2xl p-4">
      <p className="text-[10px] uppercase tracking-widest text-muted font-semibold">{label}</p>
      <p className={`text-lg md:text-xl font-bold mt-1 tabular-nums ${tone ?? ''}`}>{value}</p>
      {sub && <p className="text-[11px] text-muted mt-0.5">{sub}</p>}
    </div>
  )
}

function AccountBalances({ balances, accounts, debtsShownAbove }: {
  balances: SnapshotBalance[]
  accounts: FinanceAccount[]
  /** The dedicated Debts section is already rendering them — don't say it twice. */
  debtsShownAbove: boolean
}) {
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
        {debts.length > 0 && !debtsShownAbove && (
          <>
            <GroupTitle>{t('debtsOwed')}</GroupTitle>
            {debts.map((b) => <Row key={b.account} b={b} owed />)}
          </>
        )}
      </div>
    </div>
  )
}
