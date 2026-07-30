import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { createServiceClient } from '@/lib/supabase/service'
import { getModuleState } from '@/lib/modules'
import { merchantKey, merchantDisplayName } from '@/features/finances/lib/merchant-key'
import type { FinanceMovement, FinanceRecurring } from '@/features/finances/types/finances'

/**
 * GET /api/finanzas/signals — CANDIDATES, not conclusions (PRP 07).
 *
 * The split this route exists to enforce: **grouping is arithmetic, matching
 * is judgment.**
 *
 * This side does the arithmetic — group statement-imported movements by
 * merchant, keep the ones recurring across ≥3 distinct months, and say whether
 * each lines up with a declared `finance_recurring` row. Deterministic, cheap,
 * testable.
 *
 * The finance agent does the judgment: deciding that Netflix "went up" versus
 * simply having a variable charge, or that an undeclared repeat is a zombie
 * subscription rather than the rent. It proposes, the human confirms.
 *
 * Putting a similarity threshold in here and calling it detection would be the
 * worst of both: arbitrary, invisible, and wrong in ways nobody can inspect.
 */

/** Amount variation under this reads as "the same charge". */
const AMOUNT_TOLERANCE = 0.02
/** Below this many distinct months it's a coincidence, not a pattern. */
const MIN_MONTHS = 3

async function authorized(request: Request): Promise<boolean> {
  const expected = process.env.OPENCLAW_GATEWAY_TOKEN
  const header = request.headers.get('authorization')
  if (expected && header?.replace('Bearer ', '') === expected) return true
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  const role = await getUserRole(user.id)
  return role === 'owner' || role === 'admin'
}

export async function GET(request: Request) {
  if (!(await authorized(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { enabled } = await getModuleState('finances')
  if (!enabled) {
    return NextResponse.json({ error: 'The finances module is disabled for this installation' }, { status: 404 })
  }

  const service = createServiceClient()
  // A year of history: enough to see an annual pattern, bounded enough to stay
  // one query.
  const since = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10)

  const [{ data: mvRows, error }, { data: recRows }, { data: accountRows }] = await Promise.all([
    service.from('finance_movements').select('*').gte('date', since).eq('type', 'gasto'),
    service.from('finance_recurring').select('*').eq('is_active', true),
    service.from('finance_accounts').select('id, name'),
  ])
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const movements = (mvRows ?? []) as FinanceMovement[]
  const recurring = (recRows ?? []) as FinanceRecurring[]
  const accountName = new Map((accountRows ?? []).map((a) => [a.id as string, a.name as string]))

  interface Group {
    merchant_key: string
    display_name: string
    occurrences: { date: string; amount: number; currency: string; account?: string }[]
  }
  const groups = new Map<string, Group>()
  for (const m of movements) {
    if (m.is_correction) continue
    // Statement-imported only: a conversationally-captured expense is
    // something the human already knows about by definition.
    if (!m.source_document_id) continue
    const key = m.merchant_key ?? merchantKey(m.note)
    if (!key) continue
    const g = groups.get(key) ?? { merchant_key: key, display_name: merchantDisplayName(key), occurrences: [] }
    g.occurrences.push({
      date: m.date,
      amount: m.amount,
      currency: m.currency,
      account: accountName.get(m.account_id),
    })
    groups.set(key, g)
  }

  interface Candidate {
    merchant_key: string
    display_name: string
    months: number
    occurrences: number
    first_amount: number
    latest_amount: number
    min_amount: number
    max_amount: number
    currency: string
    account?: string
    last_seen: string
    /** Amount is stable across occurrences ⇒ looks like a subscription. */
    stable_amount: boolean
    declared_as: { id: string; name: string; amount: number; currency: string } | null
  }
  const candidates: Candidate[] = []
  for (const g of groups.values()) {
    const months = new Set(g.occurrences.map((o) => o.date.slice(0, 7)))
    if (months.size < MIN_MONTHS) continue

    const sorted = [...g.occurrences].sort((a, b) => (a.date < b.date ? -1 : 1))
    const amounts = sorted.map((o) => o.amount)
    const first = amounts[0]
    const latest = amounts[amounts.length - 1]
    const min = Math.min(...amounts)
    const max = Math.max(...amounts)

    // Does a DECLARED recurring row look like this? Name proximity plus amount.
    // Reported as a fact ("these look related"), never as a verdict.
    const match = recurring.find((r) => {
      const rk = merchantKey(r.name)
      if (!rk) return false
      const nameLooksSame = rk === g.merchant_key || g.merchant_key.includes(rk) || rk.includes(g.merchant_key)
      if (!nameLooksSame) return false
      return Math.abs(r.amount - latest) / Math.max(r.amount, latest) < 0.5
    })

    candidates.push({
      merchant_key: g.merchant_key,
      display_name: g.display_name,
      months: months.size,
      occurrences: sorted.length,
      first_amount: first,
      latest_amount: latest,
      min_amount: min,
      max_amount: max,
      currency: sorted[0].currency,
      account: sorted[0].account,
      last_seen: sorted[sorted.length - 1].date,
      stable_amount: max === 0 ? true : (max - min) / max <= AMOUNT_TOLERANCE,
      declared_as: match ? { id: match.id, name: match.name, amount: match.amount, currency: match.currency } : null,
    })
  }

  candidates.sort((a, b) => b.occurrences - a.occurrences)

  return NextResponse.json({
    candidates,
    /** Stated so the agent can qualify its own claims rather than overreach. */
    method: {
      window_days: 365,
      min_distinct_months: MIN_MONTHS,
      amount_tolerance: AMOUNT_TOLERANCE,
      note:
        'Grouping only. Whether a change is a price rise, and whether an undeclared repeat is a forgotten subscription, are judgments for the agent — not decided here.',
    },
  })
}
