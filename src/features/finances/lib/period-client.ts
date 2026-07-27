import type { FinanceRange } from '../types/finances'

/**
 * The client's view of a period (PRP 23) — what the picker holds and what the
 * URL carries.
 *
 * Deliberately NOT the server's `ResolvedPeriod`: this is the *request*, a tiny
 * union of what a person can ask for, while `ResolvedPeriod` is the *answer*
 * (clamped window, nominal span, comparable predecessor). Keeping them separate
 * means the client never has to reimplement clamping to render a label, and the
 * server stays the only place that decides what "2026" resolves to today.
 */
export type FinancePeriod =
  | { kind: 'rolling'; range: FinanceRange }
  | { kind: 'year'; year: number }
  | { kind: 'month'; year: number; month: number }
  | { kind: 'custom'; from: string; to: string }

export const DEFAULT_PERIOD: FinancePeriod = { kind: 'rolling', range: '30d' }

/** Query string for `/api/finanzas` and `/api/finanzas/export`. */
export function periodToQuery(p: FinancePeriod): string {
  switch (p.kind) {
    case 'year': return `year=${p.year}`
    case 'month': return `year=${p.year}&month=${p.month}`
    case 'custom': return `from=${p.from}&to=${p.to}`
    default: return `range=${p.range}`
  }
}

/**
 * Compact form for the browser URL: `30d`, `2026`, `2026-07`, `2026-01-01..2026-06-30`.
 *
 * One param instead of four so a link stays readable and so there is no way to
 * express a contradictory state (`?year=2026&range=30d`) that the client and
 * the server might resolve differently.
 */
export function periodToParam(p: FinancePeriod): string {
  switch (p.kind) {
    case 'year': return String(p.year)
    case 'month': return `${p.year}-${String(p.month).padStart(2, '0')}`
    case 'custom': return `${p.from}..${p.to}`
    default: return p.range
  }
}

const ROLLING = new Set<string>(['30d', '3m', '6m', '12m'])

export function periodFromParam(raw: string | null | undefined): FinancePeriod {
  if (!raw) return DEFAULT_PERIOD
  if (ROLLING.has(raw)) return { kind: 'rolling', range: raw as FinanceRange }
  if (/^\d{4}$/.test(raw)) return { kind: 'year', year: Number(raw) }
  const month = /^(\d{4})-(\d{2})$/.exec(raw)
  if (month) {
    const m = Number(month[2])
    if (m >= 1 && m <= 12) return { kind: 'month', year: Number(month[1]), month: m }
  }
  const custom = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/.exec(raw)
  if (custom && custom[1] <= custom[2]) return { kind: 'custom', from: custom[1], to: custom[2] }
  // Anything else is a hand-edited or stale link. Fall back rather than throw:
  // this drives the whole page, and a bad param should show the default view.
  return DEFAULT_PERIOD
}

export function samePeriod(a: FinancePeriod, b: FinancePeriod): boolean {
  return periodToParam(a) === periodToParam(b)
}

/** Years worth offering in the picker, newest first. */
export function selectableYears(firstMovement: string | null, today: string): number[] {
  const last = Number(today.slice(0, 4))
  const first = firstMovement ? Number(firstMovement.slice(0, 4)) : last
  const years: number[] = []
  for (let y = last; y >= first; y--) years.push(y)
  return years
}
