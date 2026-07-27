import type { FinanceRecurring } from '../types/finances'

/**
 * upcoming.ts — "what's already committed?" (family-finance epic, PRP 07).
 *
 * Expands `finance_recurring` rows into concrete dated charges. Pure and
 * unit-tested, because the two cases that break naive implementations both
 * produce *plausible wrong dates* rather than errors:
 *
 *  1. **A charge on the 31st in a 30-day month.** Naively constructing
 *     `new Date(2026, 3, 31)` for April rolls over to May 1st — the charge
 *     silently moves into the next month and the 30-day total is wrong.
 *     Real billing clamps to the last day of the month; so do we.
 *  2. **An annual renewal.** It has a month AND a day, and it must appear in
 *     the window exactly once — this year's if it hasn't passed, next year's
 *     if it has.
 *
 * "Today" comes from the caller in `FINANCE_TZ`, never from the server clock:
 * a job running at 01:00 UTC would otherwise compute a different "today" than
 * the family is living in.
 */

export interface UpcomingCharge {
  /** YYYY-MM-DD */
  date: string
  name: string
  /** Original amount, in its own currency. */
  amount: number
  currency: string
  account?: string
  category?: string
  source: 'recurring' | 'statement'
}

/** Days in a given month. `month` is 1-12. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function iso(year: number, month: number, day: number): string {
  const clamped = Math.min(day, daysInMonth(year, month))
  return `${year}-${String(month).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`
}

/** Calendar days between two YYYY-MM-DD dates (b − a). */
export function daysBetween(a: string, b: string): number {
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)
  return Math.round(ms / 86_400_000)
}

/**
 * Every charge falling in `(today, today + horizonDays]`, sorted by date.
 *
 * `today` is exclusive: a charge that already hit today is history, not a
 * commitment. Counting it would inflate "what's coming" by whatever was paid
 * this morning.
 */
export function expandUpcoming(
  recurring: FinanceRecurring[],
  todayISO: string,
  horizonDays = 90,
  accountNameById?: Map<string, string>,
): UpcomingCharge[] {
  const [ty, tm, td] = todayISO.split('-').map(Number)
  const out: UpcomingCharge[] = []

  for (const r of recurring) {
    if (!r.is_active) continue
    const base = {
      name: r.name,
      amount: r.amount,
      currency: r.currency,
      account: r.account_id ? accountNameById?.get(r.account_id) : undefined,
      category: r.category,
      source: 'recurring' as const,
    }

    if (r.periodicity === 'anual') {
      if (!r.charge_month) continue
      // This year's if it's still ahead, next year's otherwise.
      for (const year of [ty, ty + 1]) {
        const date = iso(year, r.charge_month, r.charge_day)
        const delta = daysBetween(todayISO, date)
        if (delta > 0 && delta <= horizonDays) out.push({ date, ...base })
      }
      continue
    }

    // Monthly: walk forward month by month across the horizon. The clamp in
    // `iso` is what keeps a 31st charge on the 30th in April instead of
    // rolling into May.
    let year = ty
    let month = tm
    // Start from this month; if its charge day already passed, the loop's
    // `delta > 0` test drops it and the next month picks up.
    for (let i = 0; i <= Math.ceil(horizonDays / 28) + 1; i++) {
      const date = iso(year, month, r.charge_day)
      const delta = daysBetween(todayISO, date)
      if (delta > 0 && delta <= horizonDays) out.push({ date, ...base })
      month += 1
      if (month > 12) { month = 1; year += 1 }
    }
    void td
  }

  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

/** Total of the charges falling within `days`, converted by `toBase`. */
export function committedWithin(
  charges: UpcomingCharge[],
  todayISO: string,
  days: number,
  toBase: (amount: number, currency: string) => number,
): number {
  return charges
    .filter((c) => daysBetween(todayISO, c.date) <= days)
    .reduce((sum, c) => sum + toBase(c.amount, c.currency), 0)
}
