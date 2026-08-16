import type { DemoMovement } from './data'

/**
 * Simple, honestly-labelled aggregates computed directly from the demo
 * ledger (demo-mode epic, PRP 06) — deliberately NOT a reimplementation of
 * the real `FinanceSummary` (period resolution, coverage, year-over-year
 * comparison, debt payoff projection, investment tracking: see
 * `src/features/finances/types/finances.ts`, computed server-side across
 * 1600+ lines in `/api/finanzas/route.ts`). Reusing that logic client-side
 * isn't possible (it's server-only, not an importable pure function) and
 * reimplementing all of it for a demo would risk exactly the kind of
 * fabricated precision the epic's own hazard about Finanzas warns against.
 * This computes what it computes correctly and shows nothing it can't back
 * up — no runway, no payoff projections, no comparisons.
 */
export interface MonthTotal {
  /** `YYYY-MM` */
  key: string
  label: string
  income: number
  expense: number
}

export interface DemoFinanceSummary {
  totalIncome: number
  totalExpense: number
  net: number
  months: MonthTotal[]
  categoryTotals: Array<{ category: string; total: number }>
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function computeDemoSummary(movements: readonly DemoMovement[], locale: string): DemoFinanceSummary {
  const monthFormatter = new Intl.DateTimeFormat(locale, { month: 'short', year: '2-digit' })
  const monthBuckets = new Map<string, { income: number; expense: number; date: Date }>()
  const categoryBuckets = new Map<string, number>()

  let totalIncome = 0
  let totalExpense = 0

  for (const movement of movements) {
    const date = new Date(movement.date)
    const key = monthKey(date)
    const bucket = monthBuckets.get(key) ?? { income: 0, expense: 0, date }
    if (movement.type === 'ingreso') {
      bucket.income += movement.amount
      totalIncome += movement.amount
    } else if (movement.type === 'gasto') {
      bucket.expense += Math.abs(movement.amount)
      totalExpense += Math.abs(movement.amount)
      categoryBuckets.set(movement.category, (categoryBuckets.get(movement.category) ?? 0) + Math.abs(movement.amount))
    }
    monthBuckets.set(key, bucket)
  }

  const months: MonthTotal[] = [...monthBuckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, bucket]) => ({
      key,
      label: monthFormatter.format(bucket.date),
      income: Math.round(bucket.income * 100) / 100,
      expense: Math.round(bucket.expense * 100) / 100,
    }))

  const categoryTotals = [...categoryBuckets.entries()]
    .map(([category, total]) => ({ category, total: Math.round(total * 100) / 100 }))
    .sort((a, b) => b.total - a.total)

  return {
    totalIncome: Math.round(totalIncome * 100) / 100,
    totalExpense: Math.round(totalExpense * 100) / 100,
    net: Math.round((totalIncome - totalExpense) * 100) / 100,
    months,
    categoryTotals,
  }
}
