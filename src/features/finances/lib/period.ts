import { daysInMonth, daysBetween } from './upcoming'

/**
 * Period resolution for /finanzas (PRP 23).
 *
 * Before this, the only period was a ROLLING window — N days back from today —
 * so "2026" and "June" were unaskable. Calendar periods bring two hazards that
 * a rolling window doesn't have, and this module exists to hold both in one
 * place rather than let each caller re-derive them:
 *
 *  1. **A calendar period can be unfinished.** Asking for 2026 on July 27th and
 *     dividing by 365 understates the monthly burn by ~2x. Every period is
 *     therefore CLAMPED to today, and it reports the nominal span separately so
 *     the UI can say "so far" instead of implying a full year.
 *
 *  2. **"The previous period" means different things.** For a rolling window it
 *     is the preceding N days. For a calendar year it is the previous calendar
 *     YEAR — not "the 365 days before January 1st", which lands on the same
 *     dates only by coincidence and diverges the moment a leap year or a month
 *     boundary is involved. A comparison labelled "vs. 2025" that quietly means
 *     "vs. the 365 days ending 2025-12-31" is wrong in a way nobody can see.
 *
 * Pure and dateless: `today` is always passed in (the caller owns FINANCE_TZ),
 * so this is unit-testable and can't drift with the server's clock.
 */

export type PeriodKind = 'rolling' | 'year' | 'month' | 'custom'

export const ROLLING_RANGE_DAYS: Record<string, number> = {
  '30d': 30, '3m': 90, '6m': 180, '12m': 365,
}

export interface PeriodRequest {
  range?: string | null
  year?: string | null
  month?: string | null
  from?: string | null
  to?: string | null
}

export interface ResolvedPeriod {
  kind: PeriodKind
  /** Echoed back so the client can label without re-parsing the URL. */
  range: string
  year: number | null
  month: number | null
  /** The window actually aggregated over — `to` is clamped to today. */
  from: string
  to: string
  /** Inclusive day count of [from, to]. Drives burn rates and the series. */
  days: number
  /** The period's nominal end, BEFORE clamping. Equals `to` for finished periods. */
  nominal_to: string
  /** Inclusive day count of the nominal period. `days` ≤ this. */
  nominal_days: number
  /** The comparable preceding period — see the note above about what that means. */
  prev_from: string
  prev_to: string
}

export interface PeriodCoverage {
  /** Earliest movement in the WHOLE ledger; null when the ledger is empty. */
  first_movement: string | null
  period_start: string
  period_end: string
  /** max(period_start, first_movement) — where real data actually begins. */
  covered_from: string
  covered_to: string
  covered_days: number
  period_days: number
  /**
   * True when the period extends beyond the data — either it hasn't finished,
   * or the ledger starts after it did. A partial period must never be drawn as
   * a plain bar next to a complete one.
   */
  partial: boolean
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function isIsoDate(v: string | null | undefined): v is string {
  if (!v || !ISO_DATE.test(v)) return false
  // Rejects 2026-02-31: Date.UTC rolls it forward, so a round-trip catches it.
  const [y, m, d] = v.split('-').map(Number)
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)
}

/** `n` days after `iso` (negative goes back). Pure string arithmetic via UTC. */
export function addDays(iso: string, n: number): string {
  const t = Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000
  return new Date(t).toISOString().slice(0, 10)
}

/** Inclusive span: `spanDays('2026-01-01', '2026-01-01') === 1`. */
export function spanDays(from: string, to: string): number {
  return daysBetween(from, to) + 1
}

function minIso(a: string, b: string): string {
  return a <= b ? a : b
}

function maxIso(a: string, b: string): string {
  return a >= b ? a : b
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * Resolve whatever the caller asked for into one window + its comparable
 * predecessor. Anything unparseable falls back to the 30-day rolling window
 * rather than erroring: this drives the whole page, and a typo'd query param
 * should show the default page, not a 400.
 */
export function resolvePeriod(req: PeriodRequest, today: string): ResolvedPeriod {
  // ── Explicit custom window ────────────────────────────────────────────────
  if (isIsoDate(req.from) && isIsoDate(req.to) && req.from <= req.to) {
    const nominalTo = req.to
    const to = minIso(nominalTo, today)
    const days = spanDays(req.from, to)
    const nominalDays = spanDays(req.from, nominalTo)
    return {
      kind: 'custom',
      range: 'custom',
      year: null,
      month: null,
      from: req.from,
      to,
      days,
      nominal_to: nominalTo,
      nominal_days: nominalDays,
      // Preceding window of the same NOMINAL length, so a half-finished custom
      // window is still compared against a full one of its own size.
      prev_from: addDays(req.from, -nominalDays),
      prev_to: addDays(req.from, -1),
    }
  }

  // ── Calendar month ────────────────────────────────────────────────────────
  const year = req.year ? Number(req.year) : NaN
  const month = req.month ? Number(req.month) : NaN
  if (Number.isInteger(year) && year > 1970 && year < 3000 && Number.isInteger(month) && month >= 1 && month <= 12) {
    const from = `${year}-${pad(month)}-01`
    const nominalTo = `${year}-${pad(month)}-${pad(daysInMonth(year, month))}`
    const to = minIso(nominalTo, today)
    const prevYear = month === 1 ? year - 1 : year
    const prevMonth = month === 1 ? 12 : month - 1
    return {
      kind: 'month',
      range: 'month',
      year,
      month,
      from,
      to,
      days: spanDays(from, to),
      nominal_to: nominalTo,
      nominal_days: daysInMonth(year, month),
      prev_from: `${prevYear}-${pad(prevMonth)}-01`,
      prev_to: `${prevYear}-${pad(prevMonth)}-${pad(daysInMonth(prevYear, prevMonth))}`,
    }
  }

  // ── Calendar year ─────────────────────────────────────────────────────────
  if (Number.isInteger(year) && year > 1970 && year < 3000) {
    const from = `${year}-01-01`
    const nominalTo = `${year}-12-31`
    const to = minIso(nominalTo, today)
    return {
      kind: 'year',
      range: 'year',
      year,
      month: null,
      from,
      to,
      days: spanDays(from, to),
      nominal_to: nominalTo,
      nominal_days: spanDays(from, nominalTo),
      // The previous CALENDAR year, not "the 365 days before Jan 1".
      prev_from: `${year - 1}-01-01`,
      prev_to: `${year - 1}-12-31`,
    }
  }

  // ── Rolling window (the default, unchanged behaviour) ─────────────────────
  const key = req.range && req.range in ROLLING_RANGE_DAYS ? req.range : '30d'
  const days = ROLLING_RANGE_DAYS[key]
  const from = addDays(today, -(days - 1))
  return {
    kind: 'rolling',
    range: key,
    year: null,
    month: null,
    from,
    to: today,
    days,
    nominal_to: today,
    nominal_days: days,
    prev_from: addDays(from, -days),
    prev_to: addDays(from, -1),
  }
}

/**
 * How much of the period the ledger can actually speak for.
 *
 * A rolling window is complete by construction — it ends today. A calendar
 * period can be partial from either end: unfinished (2026 in July) or starting
 * before the ledger does (2025, when the first statement is from December 16th).
 * Both produce the same failure if ignored: a bar chart where 15 days of data
 * sit next to a full year and the reader sees a 100x jump in spending.
 */
export function periodCoverage(
  period: ResolvedPeriod,
  firstMovement: string | null,
): PeriodCoverage {
  const periodStart = period.from
  const periodEnd = period.nominal_to
  const coveredFrom = firstMovement ? maxIso(periodStart, firstMovement) : periodStart
  const coveredTo = period.to
  // A period entirely before the ledger starts has NO covered days — not a
  // negative count, which would make a ratio wrap around into "complete".
  const coveredDays = coveredFrom > coveredTo ? 0 : spanDays(coveredFrom, coveredTo)
  const periodDays = period.nominal_days
  return {
    first_movement: firstMovement,
    period_start: periodStart,
    period_end: periodEnd,
    covered_from: coveredFrom,
    covered_to: coveredTo,
    covered_days: coveredDays,
    period_days: periodDays,
    partial: coveredDays < periodDays,
  }
}

/** Below this, a period is too thin to compare against a complete one. */
export const PARTIAL_BAR_THRESHOLD = 0.5

export function coverageRatio(c: PeriodCoverage): number {
  return c.period_days > 0 ? c.covered_days / c.period_days : 0
}
