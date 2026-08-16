import { describe, expect, it } from 'vitest'
import { demoFinances } from './data'
import { computeDemoSummary } from './summary'

// Real institution names this installation's actual finance memories
// reference (Chase/Amex/PayPal/TruStone/Royal Credit Union/SoFi) must never
// appear in the demo ledger, per the epic's own hazard about this being its
// highest-risk dataset.
const REAL_INSTITUTIONS = ['chase', 'amex', 'american express', 'paypal', 'trustone', 'royal credit union', 'sofi']

describe('demoFinances', () => {
  it('generates a 6-month ledger with plausible volume', () => {
    const { movements } = demoFinances('en')
    // 5 months of a trailing card-payment line + 6 of everything else — see
    // the generator's own comment: month 0 never sees a card payment yet
    // (nothing owed until THAT month's card spending posts).
    expect(movements.length).toBeGreaterThan(100)
  })

  it('every date falls within the last 6 months of "now"', () => {
    const { movements } = demoFinances('en')
    const now = Date.now()
    const sixMonthsMs = 186 * 86_400_000
    for (const m of movements) {
      const t = new Date(m.date).getTime()
      expect(t).toBeLessThanOrEqual(now)
      expect(t).toBeGreaterThan(now - sixMonthsMs)
    }
  })

  it('no account name matches a real institution this installation uses', () => {
    const { accounts } = demoFinances('en')
    for (const account of accounts) {
      const lower = account.name.toLowerCase()
      for (const real of REAL_INSTITUTIONS) {
        expect(lower.includes(real)).toBe(false)
      }
    }
  })

  it('every amount is a round-ish synthetic figure, not a statement-like fraction', () => {
    // Not literally integer (groceries/dining vary by design) but never a
    // cents value that reads as copied from a real statement — checked via
    // the recurring/fixed lines, which ARE exactly round.
    const { recurring } = demoFinances('en')
    for (const r of recurring) {
      expect(Number.isInteger(r.amount)).toBe(true)
    }
  })

  it('every movement references a real demo account id', () => {
    const { accounts, movements } = demoFinances('en')
    const ids = new Set(accounts.map((a) => a.id))
    for (const m of movements) {
      expect(ids.has(m.accountId)).toBe(true)
      if (m.counterAccountId) expect(ids.has(m.counterAccountId)).toBe(true)
    }
  })

  it('liability accounts (card, loan) carry a positive balance meaning money owed', () => {
    const { accounts } = demoFinances('en')
    const card = accounts.find((a) => a.id === 'demo-acc-card')
    const loan = accounts.find((a) => a.id === 'demo-acc-loan')
    expect(card?.isLiability).toBe(true)
    expect(loan?.isLiability).toBe(true)
    expect(card!.balance).toBeGreaterThanOrEqual(0)
  })

  it('en and es produce the same ids, dates, and amounts — only account/recurring names differ', () => {
    const en = demoFinances('en')
    const es = demoFinances('es')
    expect(en.movements.map((m) => m.id)).toEqual(es.movements.map((m) => m.id))
    expect(en.movements.map((m) => m.date)).toEqual(es.movements.map((m) => m.date))
    expect(en.movements.map((m) => m.amount)).toEqual(es.movements.map((m) => m.amount))
    expect(en.accounts.map((a) => a.balance)).toEqual(es.accounts.map((a) => a.balance))
  })
})

describe('computeDemoSummary', () => {
  it('totalIncome minus totalExpense equals net', () => {
    const { movements } = demoFinances('en')
    const summary = computeDemoSummary(movements, 'en-US')
    expect(Math.round((summary.totalIncome - summary.totalExpense) * 100) / 100).toBe(summary.net)
  })

  it('sums every month to the same total as the flat totals', () => {
    const { movements } = demoFinances('en')
    const summary = computeDemoSummary(movements, 'en-US')
    const monthIncome = summary.months.reduce((sum, m) => sum + m.income, 0)
    const monthExpense = summary.months.reduce((sum, m) => sum + m.expense, 0)
    expect(Math.round(monthIncome * 100) / 100).toBe(summary.totalIncome)
    expect(Math.round(monthExpense * 100) / 100).toBe(summary.totalExpense)
  })

  it('category totals sum to the total expense', () => {
    const { movements } = demoFinances('en')
    const summary = computeDemoSummary(movements, 'en-US')
    const categorySum = summary.categoryTotals.reduce((sum, c) => sum + c.total, 0)
    expect(Math.round(categorySum * 100) / 100).toBe(summary.totalExpense)
  })
})
