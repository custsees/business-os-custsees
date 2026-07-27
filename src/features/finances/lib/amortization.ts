/**
 * amortization.ts — when is this loan actually paid off? (PRP 07)
 *
 * Deterministic arithmetic, so it lives in code rather than in the model: the
 * page and the agent must quote the same payoff date, and "roughly 2031" from
 * a language model is not the same kind of answer as an amortization schedule.
 *
 * Every input comes from a statement (PRP 03 stores rates and minimum payments
 * in `extracted`). When one is missing the answer is "we don't know yet, the
 * statement didn't say" — never a guessed rate. A projection built on an
 * invented interest rate is worse than no projection, because it looks
 * authoritative and is off by years.
 */

export interface AmortizationInput {
  /** Outstanding balance, positive. */
  balance: number
  /** Nominal ANNUAL rate as a percentage, e.g. 10.75 for 10.75%. */
  annualRatePct: number
  /** Fixed payment applied each period. */
  payment: number
  /** Payments per year. 12 = monthly. */
  periodsPerYear?: number
  /** Safety bound; also what distinguishes "long" from "never". */
  maxPeriods?: number
}

export type AmortizationResult =
  | {
      ok: true
      periods: number
      totalInterest: number
      totalPaid: number
      /** The final payment, usually smaller than the rest. */
      finalPayment: number
    }
  | { ok: false; reason: 'payment_too_small' | 'invalid_input' }

export function amortize(input: AmortizationInput): AmortizationResult {
  const { balance, annualRatePct, payment } = input
  const periodsPerYear = input.periodsPerYear ?? 12
  const maxPeriods = input.maxPeriods ?? 12 * 100 // a century is "never"

  if (!(balance > 0) || !(payment > 0) || annualRatePct < 0 || periodsPerYear <= 0) {
    return { ok: false, reason: 'invalid_input' }
  }

  const periodRate = annualRatePct / 100 / periodsPerYear

  // The case that matters most and is easiest to get wrong: a payment that
  // doesn't cover the period's interest never reduces the balance. Looping
  // would spin to maxPeriods and report "100 years" — technically bounded, but
  // it tells the family the wrong story. The truth is "at this payment, never".
  if (periodRate > 0 && payment <= balance * periodRate) {
    return { ok: false, reason: 'payment_too_small' }
  }

  let remaining = balance
  let totalInterest = 0
  let periods = 0
  let finalPayment = payment

  while (remaining > 0 && periods < maxPeriods) {
    const interest = remaining * periodRate
    const principal = payment - interest
    totalInterest += interest
    if (principal >= remaining) {
      // Last one: pay off what's left plus that period's interest.
      finalPayment = remaining + interest
      remaining = 0
    } else {
      remaining -= principal
    }
    periods += 1
  }

  if (remaining > 0) return { ok: false, reason: 'payment_too_small' }

  return {
    ok: true,
    periods,
    totalInterest: Math.round(totalInterest * 100) / 100,
    totalPaid: Math.round((payment * (periods - 1) + finalPayment) * 100) / 100,
    finalPayment: Math.round(finalPayment * 100) / 100,
  }
}

/** `fromISO` plus `months`, clamped to the target month's length. */
export function addMonths(fromISO: string, months: number): string {
  const [y, m, d] = fromISO.split('-').map(Number)
  const total = (m - 1) + months
  const year = y + Math.floor(total / 12)
  const month = (total % 12 + 12) % 12 + 1
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
}
