import type { Locale } from '@/i18n/config'

/**
 * Demo Finanzas ledger (demo-mode epic, PRP 06) — the epic's highest-risk
 * dataset, per its own README: mistaking invented money for real money is
 * a genuinely bad outcome, not a cosmetic slip. Every account name is
 * deliberately fictional and does NOT match any real institution this
 * installation's actual records use (Chase/Amex/PayPal/TruStone/Royal
 * Credit Union/SoFi) — see the epic README's ground truth on this
 * installation's real accounts. Every amount is a round, obviously
 * synthetic number (`1,500.00`, never `1,458.89`) for the same reason.
 *
 * Read-only by design (unlike Board/Calendar): the real page's only
 * client-side write is `CategoryRuleModal`'s merchant categorization rule,
 * a narrow power-user feature this demo's simplified summary view has no
 * matching UI for in the first place — nothing to seal because there is
 * nothing to write.
 *
 * Clock-relative (epic hazard 5): every movement is generated across the
 * 6 months ending "now," recomputed at read time — never a pinned date.
 *
 * Category ids (`salario`, `vivienda`, `despensa`, …) are the REAL product
 * taxonomy (`financeCategoryLabels.ts`'s `KNOWN_CATEGORIES`), so labels
 * come from the app's own existing `finances.categories.*` i18n — no new
 * category vocabulary invented for the demo.
 */

export type DemoAccountKind = 'banco' | 'credito' | 'hipoteca'

export interface DemoAccount {
  id: string
  name: string
  kind: DemoAccountKind
  /** true for a liability account (credito/hipoteca) — its `balance` is
   * money OWED, not held. */
  isLiability: boolean
  balance: number
}

export type DemoMovementType = 'gasto' | 'ingreso' | 'transferencia' | 'pago_deuda'

export interface DemoMovement {
  id: string
  date: string
  type: DemoMovementType
  accountId: string
  /** The other account for a transfer/debt payment; null for a plain gasto/ingreso. */
  counterAccountId: string | null
  category: string
  amount: number
}

export interface DemoRecurring {
  id: string
  name: string
  category: string
  amount: number
  chargeDay: number
  accountId: string
}

export interface DemoFinances {
  accounts: DemoAccount[]
  movements: DemoMovement[]
  recurring: DemoRecurring[]
}

interface AccountSeed {
  id: string
  name: Record<Locale, string>
  kind: DemoAccountKind
  startingBalance: number
}

const ACCOUNTS: AccountSeed[] = [
  { id: 'demo-acc-checking', name: { en: 'Everyday Checking', es: 'Cuenta de Cheques' }, kind: 'banco', startingBalance: 3000 },
  { id: 'demo-acc-card', name: { en: 'Rewards Card', es: 'Tarjeta de Recompensas' }, kind: 'credito', startingBalance: 0 },
  { id: 'demo-acc-savings', name: { en: 'Emergency Fund', es: 'Fondo de Emergencia' }, kind: 'banco', startingBalance: 8000 },
  { id: 'demo-acc-loan', name: { en: 'Home Loan', es: 'Préstamo Hipotecario' }, kind: 'hipoteca', startingBalance: 250000 },
]

const RECURRING: Array<{ id: string; name: Record<Locale, string>; category: string; amount: number; chargeDay: number; accountId: string }> = [
  { id: 'demo-rec-rent', name: { en: 'Rent', es: 'Renta' }, category: 'vivienda', amount: 1500, chargeDay: 1, accountId: 'demo-acc-checking' },
  { id: 'demo-rec-streaming', name: { en: 'Streaming bundle', es: 'Paquete de streaming' }, category: 'suscripciones', amount: 15, chargeDay: 10, accountId: 'demo-acc-card' },
  { id: 'demo-rec-internet', name: { en: 'Internet', es: 'Internet' }, category: 'suscripciones', amount: 60, chargeDay: 12, accountId: 'demo-acc-card' },
  { id: 'demo-rec-gym', name: { en: 'Gym membership', es: 'Membresía del gimnasio' }, category: 'suscripciones', amount: 40, chargeDay: 15, accountId: 'demo-acc-card' },
]

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function dateAt(monthsAgo: number, day: number): Date {
  const now = new Date()
  // A real ledger has no future-dated rows — clamp the CURRENT month
  // (monthsAgo === 0) to today, so a movement templated for "day 20" never
  // lands after "now" just because today happens to be earlier in the month.
  const maxDay = monthsAgo === 0 ? now.getDate() : 27
  return new Date(now.getFullYear(), now.getMonth() - monthsAgo, Math.min(day, maxDay, 27))
}

function round(n: number): number {
  return Math.round(n * 100) / 100
}

/** Builds a deterministic 6-month ledger. Same seed every call — the only
 * thing that varies run to run is "now," which shifts every date but never
 * the amounts or the relative pattern. */
export function demoFinances(locale: Locale): DemoFinances {
  const rand = mulberry32(20260815)
  const movements: DemoMovement[] = []
  const balances = new Map(ACCOUNTS.map((a) => [a.id, a.startingBalance]))

  const applyToBalance = (accountId: string, delta: number) => {
    balances.set(accountId, round((balances.get(accountId) ?? 0) + delta))
  }

  let seq = 0
  const nextId = () => `demo-mvt-${String(++seq).padStart(3, '0')}`

  const push = (monthsAgo: number, day: number, type: DemoMovementType, accountId: string, counterAccountId: string | null, category: string, amount: number) => {
    movements.push({ id: nextId(), date: dateAt(monthsAgo, day).toISOString(), type, accountId, counterAccountId, category, amount: round(amount) })
  }

  for (let m = 5; m >= 0; m--) {
    // Salary — checking account grows.
    push(m, 1, 'ingreso', 'demo-acc-checking', null, 'salario', 5000)
    applyToBalance('demo-acc-checking', 5000)

    // Rent — checking shrinks.
    push(m, 1, 'gasto', 'demo-acc-checking', null, 'vivienda', -1500)
    applyToBalance('demo-acc-checking', -1500)

    // Savings transfer — checking shrinks, savings grows.
    push(m, 2, 'transferencia', 'demo-acc-checking', 'demo-acc-savings', 'otros', -500)
    applyToBalance('demo-acc-checking', -500)
    applyToBalance('demo-acc-savings', 500)

    // Loan payment — checking shrinks, loan balance shrinks.
    push(m, 3, 'pago_deuda', 'demo-acc-checking', 'demo-acc-loan', 'otros', -1800)
    applyToBalance('demo-acc-checking', -1800)
    applyToBalance('demo-acc-loan', -1800)

    // Card statement payment — checking shrinks, card balance shrinks.
    // Charged BEFORE the card's own spending is generated below (paid off
    // the PRIOR month's balance), so this always trails what the card owed.
    const cardOwed = balances.get('demo-acc-card') ?? 0
    if (cardOwed > 0) {
      push(m, 5, 'pago_deuda', 'demo-acc-checking', 'demo-acc-card', 'otros', -cardOwed)
      applyToBalance('demo-acc-checking', -cardOwed)
      applyToBalance('demo-acc-card', -cardOwed)
    }

    // Subscriptions — card balance grows (owed more).
    for (const rec of RECURRING.filter((r) => r.id !== 'demo-rec-rent')) {
      push(m, rec.chargeDay, 'gasto', rec.accountId, null, rec.category, -rec.amount)
      applyToBalance(rec.accountId, rec.amount)
    }

    // Groceries — 4x/month, card.
    for (let i = 0; i < 4; i++) {
      const amount = round(90 + rand() * 45)
      push(m, 3 + i * 6, 'gasto', 'demo-acc-card', null, 'despensa', -amount)
      applyToBalance('demo-acc-card', amount)
    }

    // Dining — 5x/month, card.
    for (let i = 0; i < 5; i++) {
      const amount = round(20 + rand() * 35)
      push(m, 2 + i * 5, 'gasto', 'demo-acc-card', null, 'comida', -amount)
      applyToBalance('demo-acc-card', amount)
    }

    // Transport — 3x/month, card.
    for (let i = 0; i < 3; i++) {
      const amount = round(40 + rand() * 30)
      push(m, 6 + i * 8, 'gasto', 'demo-acc-card', null, 'transporte', -amount)
      applyToBalance('demo-acc-card', amount)
    }

    // Occasional: travel every other month, health on the alternating one.
    if (m % 2 === 0) {
      const amount = round(500 + rand() * 350)
      push(m, 20, 'gasto', 'demo-acc-card', null, 'viajes', -amount)
      applyToBalance('demo-acc-card', amount)
    } else {
      const amount = round(70 + rand() * 90)
      push(m, 18, 'gasto', 'demo-acc-card', null, 'salud', -amount)
      applyToBalance('demo-acc-card', amount)
    }
  }

  movements.sort((a, b) => a.date.localeCompare(b.date))

  const accounts: DemoAccount[] = ACCOUNTS.map((a) => ({
    id: a.id,
    name: a.name[locale],
    kind: a.kind,
    isLiability: a.kind === 'credito' || a.kind === 'hipoteca',
    balance: balances.get(a.id) ?? a.startingBalance,
  }))

  const recurring: DemoRecurring[] = RECURRING.map((r) => ({
    id: r.id,
    name: r.name[locale],
    category: r.category,
    amount: r.amount,
    chargeDay: r.chargeDay,
    accountId: r.accountId,
  }))

  return { accounts, movements, recurring }
}
