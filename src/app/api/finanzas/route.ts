import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getUserRole } from '@/lib/auth-utils'
import { getModuleState, type BaseCurrency } from '@/lib/modules'
import { checkTransition } from '@/features/finances/lib/document-stage'
import { toDocumentPayload } from './documents/route'
import {
  fallbackFx,
  fxFromUsdRates,
  normalizeFx,
  secondaryCurrencyFor,
  toBase,
  fromBase,
  SUPPORTED_CURRENCIES,
} from '@/features/finances/lib/fx'
import {
  EXPENSE_CATEGORIES,
  INCOME_SOURCES,
  LIABILITY_KINDS,
  type FinanceAccount,
  type FinanceFx,
  type FinanceMovement,
  type FinanceRecurring,
  type FinanceSnapshot,
  type CategoryTotal,
  type SeriesPoint,
  type FinanceDocumentStatus,
} from '@/features/finances/types/finances'

/**
 * /api/finanzas — Finanzas personales del owner (captura conversacional via agente)
 *
 * GET  → payload completo (accounts, movements del rango, snapshots, recurring, summary).
 *        Query params: ?range=30d|3m|6m|12m (default 30d, tz FINANCE_TZ)
 * POST → escritura para agentes y UI:
 *        { action: 'add_movement', movement: {...} }
 *        { action: 'add_snapshot', snapshot: {...} }
 *        { action: 'add_recurring', recurring: {...} }
 *
 * Auth (ambos métodos): sesión Supabase con rol owner/admin, O bearer
 * OPENCLAW_GATEWAY_TOKEN (agentes headless).
 */

/** Message the disabled-module 404 carries, so an agent can report the real reason. */
const MODULE_DISABLED_MESSAGE = 'The finances module is disabled for this installation'

async function moduleEnabled(): Promise<boolean> {
  return (await getModuleState('finances')).enabled
}

/** La moneda en la que se COMPUTA todo (no cómo se muestra). PRP 01/02. */
async function financeBaseCurrency(): Promise<BaseCurrency> {
  const { settings } = await getModuleState('finances')
  const value = settings.base_currency
  return typeof value === 'string' && (SUPPORTED_CURRENCIES as readonly string[]).includes(value)
    ? (value as BaseCurrency)
    : 'MXN'
}

async function isAuthorized(request: Request): Promise<boolean> {
  const authHeader = request.headers.get('authorization')
  const expectedToken = process.env.OPENCLAW_GATEWAY_TOKEN
  if (expectedToken && authHeader?.replace('Bearer ', '') === expectedToken) {
    return true
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  const role = await getUserRole(user.id)
  return role === 'owner' || role === 'admin'
}

// Zona horaria para "hoy" (fechas de movimientos/cierres). Configurable via env.
const FINANCE_TZ = process.env.FINANCE_TZ ?? 'America/Mexico_City'

function localTodayISO(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: FINANCE_TZ })
}

interface FxResult {
  fx: FinanceFx
  at: string | null // ISO del momento en que se obtuvo el FX vivo (null = respaldo)
  stale: boolean // true = no es FX vivo (se cayó a snapshot o fallback)
}

// FX vivo con cache de 1h en memoria, cacheado por MONEDA BASE — la misma
// respuesta del proveedor produce tablas distintas según la base, así que
// cachear una sola tabla devolvería tasas de otra base tras un cambio en
// Settings.
const fxCacheByBase = new Map<BaseCurrency, { fx: FinanceFx; at: number }>()

async function getLiveFx(latestSnapshotFx: FinanceFx | null, base: BaseCurrency): Promise<FxResult> {
  const cached = fxCacheByBase.get(base)
  if (cached && Date.now() - cached.at < 3600_000) {
    return { fx: cached.fx, at: new Date(cached.at).toISOString(), stale: false }
  }
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
    })
    const data = await res.json()
    const rates = data?.rates as Record<string, number> | undefined
    if (rates && typeof rates.MXN === 'number' && rates.MXN > 0) {
      // El proveedor da "unidades por 1 USD"; fxFromUsdRates espera
      // "USD por 1 unidad", así que se invierte antes de rebasar.
      const usdPerUnit: Record<string, number> = { USD: 1 }
      for (const cur of SUPPORTED_CURRENCIES) {
        const perUsd = rates[cur]
        if (typeof perUsd === 'number' && perUsd > 0) usdPerUnit[cur] = 1 / perUsd
      }
      const fx = fxFromUsdRates(usdPerUnit, base)
      fxCacheByBase.set(base, { fx, at: Date.now() })
      return { fx, at: new Date().toISOString(), stale: false }
    }
  } catch {
    // fall through
  }
  // El FX guardado del último cierre puede tener la forma vieja (MXN-shaped):
  // normalizeFx lo reexpresa contra la base actual sin reescribir el registro.
  return {
    fx: latestSnapshotFx ? normalizeFx(latestSnapshotFx, base) : fallbackFx(base),
    at: null,
    stale: true,
  }
}

/**
 * Los totales de un cierre, computados desde sus balances CRUDOS.
 *
 * Las columnas derivadas (`liquid_base`, `net_worth_base`, ...) son caché
 * reconstruible; `balances` + `fx` son la verdad. Una sola implementación,
 * usada por add_snapshot, por recompute_snapshots y por el GET — si hubiera
 * dos, un cambio de base las dejaría discrepando en silencio.
 *
 * Signos: las deudas (credito/hipoteca/credito_auto) restan del patrimonio y
 * NUNCA cuentan como líquido; por_cobrar cuenta en patrimonio pero no en
 * líquido (no puedes gastar un pagaré); las inversiones cuentan en patrimonio
 * y tampoco en líquido.
 */
function computeSnapshotTotals(
  balances: { account: string; currency: string; balance: number }[],
  kindByName: Map<string, string>,
  fx: FinanceFx,
): { liquid: number; netWorth: number; debt: number } {
  let liquid = 0
  let nonLiquidAssets = 0
  let debt = 0
  for (const b of balances) {
    const kind = kindByName.get(b.account)
    const amount = toBase(b.balance, b.currency, fx)
    if (kind && (LIABILITY_KINDS as readonly string[]).includes(kind)) debt += amount
    else if (kind === 'por_cobrar' || kind === 'inversion') nonLiquidAssets += amount
    else liquid += amount
  }
  return { liquid, netWorth: liquid + nonLiquidAssets - debt, debt }
}

// ─── GET ─────────────────────────────────────────────────────────────────────

export async function GET(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  // 404 (not 403) when the installation doesn't run finances: a module that
  // isn't part of this installation should look absent, not forbidden. Applies
  // to bearer callers too, so the agent's tools report it honestly instead of
  // hallucinating around a silent failure (PRP 01).
  if (!(await moduleEnabled())) {
    return NextResponse.json({ error: MODULE_DISABLED_MESSAGE }, { status: 404 })
  }

  const { searchParams } = new URL(request.url)
  // Rango GLOBAL: recalcula toda la página (curva, KPIs, runway). Default: últimos 30 días.
  const RANGE_DAYS: Record<string, number> = { '30d': 30, '3m': 90, '6m': 180, '12m': 365 }
  const rangeParam = searchParams.get('range') ?? '30d'
  const range = rangeParam in RANGE_DAYS ? rangeParam : '30d'
  const days = RANGE_DAYS[range]

  const service = createServiceClient()

  // Ventana del rango: `days` días hacia atrás desde hoy (tz FINANCE_TZ).
  const todayISO = localTodayISO()
  const windowStart = new Date(`${todayISO}T12:00:00Z`)
  windowStart.setUTCDate(windowStart.getUTCDate() - (days - 1))
  const fromISO = windowStart.toISOString().slice(0, 10)

  const [accountsRes, movementsRes, snapshotsRes, recurringRes] = await Promise.all([
    service.from('finance_accounts').select('*').order('created_at'),
    service
      .from('finance_movements')
      .select('*')
      .gte('date', fromISO)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false }),
    service.from('finance_snapshots').select('*').order('snapshot_date', { ascending: false }).limit(24),
    service.from('finance_recurring').select('*').eq('is_active', true).order('charge_day'),
  ])

  const firstError = accountsRes.error || movementsRes.error || snapshotsRes.error || recurringRes.error
  if (firstError) {
    return NextResponse.json({ error: firstError.message }, { status: 500 })
  }

  const accounts = (accountsRes.data ?? []) as FinanceAccount[]
  const rangeMovements = (movementsRes.data ?? []) as FinanceMovement[]
  const snapshots = (snapshotsRes.data ?? []) as FinanceSnapshot[]
  const recurring = (recurringRes.data ?? []) as FinanceRecurring[]

  const nameById = new Map(accounts.map((a) => [a.id, a.name]))
  for (const m of rangeMovements) {
    m.account_name = nameById.get(m.account_id)
    if (m.counter_account_id) m.counter_account_name = nameById.get(m.counter_account_id)
  }
  for (const r of recurring) {
    if (r.account_id) r.account_name = nameById.get(r.account_id)
  }

  // La moneda BASE de esta instalación (PRP 01). Ausente ⇒ MXN, así que una
  // instalación que nunca tocó Settings ve exactamente los mismos números.
  const base = await financeBaseCurrency()
  const latestFx = snapshots[0]?.fx ?? null
  const fxResult = await getLiveFx(latestFx, base)
  const fx = fxResult.fx

  // ── Balance del último cierre: deuda, inversiones, líquido ────────────────
  // Los cierres guardan cifras YA calculadas en la base que estaba vigente
  // entonces (columna base_currency). Si esa base ya no es la actual, esas
  // cifras están en otra moneda: se recalculan aquí desde los `balances` +
  // `fx` CRUDOS del propio cierre, que son la verdad. Por eso las columnas
  // derivadas son caché reconstruible, no fuente de verdad.
  const latest = snapshots[0] ?? null
  const kindByAccountName = new Map(accounts.map((a) => [a.name, a.kind]))
  const isLiabilityKind = (kind: string | undefined) =>
    !!kind && (LIABILITY_KINDS as readonly string[]).includes(kind)

  let debtTotalBase = 0
  let latestSnapshotLiquidBase: number | null = null
  let latestNetWorthBase: number | null = null
  let latestDeltaLiquidBase: number | null = null
  const debts: { account: string; kind: FinanceAccount['kind']; balance_base: number }[] = []
  const investments: { account: string; balance_base: number }[] = []

  if (latest) {
    const snapFx = normalizeFx(latest.fx, base)
    const kindMap = new Map(accounts.map((a) => [a.name, a.kind as string]))
    const totals = computeSnapshotTotals(latest.balances ?? [], kindMap, snapFx)
    latestSnapshotLiquidBase = Math.round(totals.liquid)
    latestNetWorthBase = Math.round(totals.netWorth)
    debtTotalBase = totals.debt

    for (const b of latest.balances ?? []) {
      const kind = kindByAccountName.get(b.account)
      const amount = Math.round(toBase(b.balance, b.currency, snapFx))
      if (isLiabilityKind(kind)) {
        debts.push({ account: b.account, kind: kind as FinanceAccount['kind'], balance_base: amount })
      } else if (kind === 'inversion') {
        investments.push({ account: b.account, balance_base: amount })
      }
    }

    // El delta vs. el cierre anterior también se recalcula desde balances
    // crudos: los dos cierres pueden haberse escrito en bases distintas.
    const previous = snapshots[1]
    if (previous) {
      const prevTotals = computeSnapshotTotals(
        previous.balances ?? [],
        kindMap,
        normalizeFx(previous.fx, base),
      )
      latestDeltaLiquidBase = Math.round(totals.liquid - prevTotals.liquid)
    }
  }

  // Agregados del rango: totales + por categoría/fuente, y buckets diarios para la curva.
  const burnByCategory = new Map<string, CategoryTotal>()
  const incomeBySource = new Map<string, CategoryTotal>()
  const incomeByDay = new Map<string, number>()
  const expenseByDay = new Map<string, number>()
  let burnRange = 0
  let incomeRange = 0
  let expenseMovementCount = 0

  for (const m of rangeMovements) {
    if (m.is_correction) continue
    const amt = toBase(m.amount, m.currency, fx)
    if (m.type === 'gasto') {
      burnRange += amt
      expenseMovementCount += 1
      expenseByDay.set(m.date, (expenseByDay.get(m.date) ?? 0) + amt)
      const key = m.category ?? 'otros'
      const entry = burnByCategory.get(key) ?? { category: key, total_base: 0, count: 0 }
      entry.total_base += amt
      entry.count += 1
      burnByCategory.set(key, entry)
    } else if (m.type === 'ingreso') {
      incomeRange += amt
      incomeByDay.set(m.date, (incomeByDay.get(m.date) ?? 0) + amt)
      const key = m.category ?? 'otros'
      const entry = incomeBySource.get(key) ?? { category: key, total_base: 0, count: 0 }
      entry.total_base += amt
      entry.count += 1
      incomeBySource.set(key, entry)
    }
  }

  // Serie diaria ACUMULADA sobre la ventana: dos curvas suaves (ingresos vs gastos).
  const series: SeriesPoint[] = []
  let cumIncome = 0
  let cumExpense = 0
  for (let i = 0; i < days; i++) {
    const d = new Date(windowStart)
    d.setUTCDate(d.getUTCDate() + i)
    const key = d.toISOString().slice(0, 10)
    cumIncome += incomeByDay.get(key) ?? 0
    cumExpense += expenseByDay.get(key) ?? 0
    series.push({ date: key, income_base: Math.round(cumIncome), expense_base: Math.round(cumExpense) })
  }

  // Recurrentes prorrateados a MXN/mes: la base FIJA del burn (renta, nómina, software).
  const recurringMonthlyBase = recurring.reduce((sum, r) => {
    const amt = toBase(r.amount, r.currency, fx)
    return sum + (r.periodicity === 'anual' ? amt / 12 : amt)
  }, 0)

  // Burn mensual REAL = cobros fijos recurrentes + promedio de gastos ÚNICOS del rango.
  // (los recurrentes viven en finance_recurring, NO como movimientos, por eso se suman aparte).
  const monthsInRange = days / 30.44
  const oneoffMonthly = monthsInRange > 0 ? burnRange / monthsInRange : 0
  const monthlyBurn = recurringMonthlyBase + oneoffMonthly
  // Con recurrentes cargados el runway ya tiene base sólida; solo es "poco confiable"
  // si NO hay recurrentes Y casi no hay gastos únicos capturados.
  const runwayLowConfidence = recurringMonthlyBase === 0 && expenseMovementCount < 3
  const latestLiquidBase = latestSnapshotLiquidBase
  const runwayMonths =
    latestLiquidBase && monthlyBurn > 0 ? Number((latestLiquidBase / monthlyBurn).toFixed(1)) : null

  return NextResponse.json({
    accounts,
    movements: rangeMovements,
    snapshots,
    recurring,
    summary: {
      range,
      days,
      fx,
      fx_at: fxResult.at,
      fx_stale: fxResult.stale,
      base_currency: base,
      burn_range_base: Math.round(burnRange),
      income_range_base: Math.round(incomeRange),
      cashflow_range_base: Math.round(incomeRange - burnRange),
      burn_by_category: [...burnByCategory.values()].sort((a, b) => b.total_base - a.total_base),
      income_by_source: [...incomeBySource.values()].sort((a, b) => b.total_base - a.total_base),
      series,
      monthly_burn_base: Math.round(monthlyBurn),
      runway_months: runwayMonths,
      runway_low_confidence: runwayLowConfidence,
      recurring_monthly_base: Math.round(recurringMonthlyBase),
      debt_total_base: Math.round(debtTotalBase),
      debts,
      investments,
      // Cifras del último cierre RECALCULADAS en la base actual desde sus
      // balances crudos. La UI lee estas, no las columnas guardadas: un cierre
      // escrito antes de un cambio de base sigue denominado en la base vieja
      // hasta que corra recompute_snapshots, y mostrarlo con el símbolo de hoy
      // sería un número correcto con la moneda equivocada.
      latest_close: latest
        ? {
            date: latest.snapshot_date,
            liquid_base: latestSnapshotLiquidBase,
            net_worth_base: latestNetWorthBase,
            delta_liquid_base: latestDeltaLiquidBase,
            liquid_secondary: latestSnapshotLiquidBase != null
              ? Math.round(fromBase(latestSnapshotLiquidBase, secondaryCurrencyFor(base), fx))
              : null,
            secondary_currency: secondaryCurrencyFor(base),
          }
        : null,
    },
  })
}

// ─── POST ────────────────────────────────────────────────────────────────────

interface AddMovementBody {
  date?: string
  type: string
  account: string
  counter_account?: string
  currency: string
  amount: number
  counter_currency?: string
  counter_amount?: number
  category?: string
  note?: string
  registered_by?: string
  is_correction?: boolean
  corrects_movement_id?: string
}

interface AddSnapshotBody {
  snapshot_date?: string
  balances: { account: string; currency?: string; balance: number }[]
  fx?: FinanceFx
  notes?: string
}

interface AddRecurringBody {
  name: string
  category?: string
  periodicity?: 'mensual' | 'anual'
  charge_day: number
  charge_month?: number
  currency: string
  amount: number
  account?: string
  notes?: string
}

interface UpdateDocumentBody {
  id: string
  status?: string
  account?: string | null
  doc_type?: string
  account_last4?: string | null
  period_start?: string | null
  period_end?: string | null
  opening_balance?: number | null
  closing_balance?: number | null
  currency?: string | null
  extracted?: Record<string, unknown>
  markdown?: string | null
  error?: string | null
}

export async function POST(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  // 404 (not 403) when the installation doesn't run finances: a module that
  // isn't part of this installation should look absent, not forbidden. Applies
  // to bearer callers too, so the agent's tools report it honestly instead of
  // hallucinating around a silent failure (PRP 01).
  if (!(await moduleEnabled())) {
    return NextResponse.json({ error: MODULE_DISABLED_MESSAGE }, { status: 404 })
  }

  let body: {
    action?: string
    movement?: AddMovementBody
    snapshot?: AddSnapshotBody
    recurring?: AddRecurringBody
    document?: UpdateDocumentBody
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const service = createServiceClient()
  const { data: accountsData, error: accountsError } = await service
    .from('finance_accounts')
    .select('*')
  if (accountsError) {
    return NextResponse.json({ error: accountsError.message }, { status: 500 })
  }
  const accounts = (accountsData ?? []) as FinanceAccount[]
  const byName = new Map(accounts.map((a) => [a.name.toLowerCase(), a]))

  // ── add_movement ──
  if (body.action === 'add_movement') {
    const mv = body.movement
    if (!mv) return NextResponse.json({ error: 'Missing movement' }, { status: 400 })

    const account = byName.get((mv.account ?? '').toLowerCase())
    if (!account) {
      return NextResponse.json(
        { error: `Cuenta desconocida: "${mv.account}". Cuentas válidas: ${accounts.map((a) => a.name).join(', ')}` },
        { status: 400 },
      )
    }
    let counterAccount: FinanceAccount | null = null
    if (mv.counter_account) {
      counterAccount = byName.get(mv.counter_account.toLowerCase()) ?? null
      if (!counterAccount) {
        return NextResponse.json({ error: `Cuenta destino desconocida: "${mv.counter_account}"` }, { status: 400 })
      }
    }

    const validTypes = ['gasto', 'ingreso', 'transferencia', 'prestamo', 'pago_deuda', 'ajuste']
    if (!validTypes.includes(mv.type)) {
      return NextResponse.json({ error: `Tipo inválido: "${mv.type}". Válidos: ${validTypes.join(', ')}` }, { status: 400 })
    }
    if (['transferencia', 'prestamo', 'pago_deuda'].includes(mv.type) && !counterAccount) {
      return NextResponse.json({ error: `Tipo "${mv.type}" requiere counter_account (destino)` }, { status: 400 })
    }
    if (!['MXN', 'USD', 'EUR'].includes(mv.currency)) {
      return NextResponse.json({ error: `Divisa inválida: "${mv.currency}"` }, { status: 400 })
    }
    if (!(typeof mv.amount === 'number' && mv.amount > 0)) {
      return NextResponse.json({ error: 'amount debe ser número > 0' }, { status: 400 })
    }
    if (mv.type === 'gasto' && mv.category && !(EXPENSE_CATEGORIES as readonly string[]).includes(mv.category)) {
      return NextResponse.json(
        { error: `Categoría inválida: "${mv.category}". Canónicas: ${EXPENSE_CATEGORIES.join(', ')}` },
        { status: 400 },
      )
    }
    if (mv.type === 'ingreso' && mv.category && !(INCOME_SOURCES as readonly string[]).includes(mv.category)) {
      return NextResponse.json(
        { error: `Fuente inválida: "${mv.category}". Canónicas: ${INCOME_SOURCES.join(', ')}` },
        { status: 400 },
      )
    }

    const { data, error } = await service
      .from('finance_movements')
      .insert({
        date: mv.date ?? localTodayISO(),
        type: mv.type,
        account_id: account.id,
        counter_account_id: counterAccount?.id ?? null,
        currency: mv.currency,
        amount: mv.amount,
        counter_currency: mv.counter_currency ?? null,
        counter_amount: mv.counter_amount ?? null,
        category: mv.category ?? null,
        note: mv.note ?? null,
        registered_by: mv.registered_by ?? 'agent',
        is_correction: mv.is_correction ?? false,
        corrects_movement_id: mv.corrects_movement_id ?? null,
      })
      .select()
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, movement: data })
  }

  // ── add_snapshot ──
  if (body.action === 'add_snapshot') {
    const snap = body.snapshot
    if (!snap?.balances?.length) {
      return NextResponse.json({ error: 'Missing snapshot.balances' }, { status: 400 })
    }

    let balances: { account: string; currency: string; balance: number }[]
    try {
      balances = snap.balances.map((b) => {
        const account = byName.get((b.account ?? '').toLowerCase())
        if (!account) throw new Error(`Cuenta desconocida en balances: "${b.account}"`)
        return { account: account.name, currency: b.currency ?? account.currency, balance: b.balance }
      })
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : 'Balances inválidos' }, { status: 400 })
    }

    const base = await financeBaseCurrency()

    const { data: prevData } = await service
      .from('finance_snapshots')
      .select('snapshot_date, liquid_base, net_worth_base, base_currency, balances, fx')
      .order('snapshot_date', { ascending: false })
      .limit(1)
    const prev = prevData?.[0] as FinanceSnapshot | undefined

    const fx = snap.fx ? normalizeFx(snap.fx, base) : (await getLiveFx(prev?.fx ?? null, base)).fx

    const kindByName = new Map(accounts.map((a) => [a.name, a.kind]))
    const totals = computeSnapshotTotals(balances, kindByName, fx)

    // El cierre previo puede estar en OTRA base (cambió la moneda entre
    // cierres). Comparar cifras de bases distintas produciría un delta sin
    // sentido, así que se recalcula desde sus balances crudos en la base
    // actual antes de restar.
    const prevTotals = prev
      ? computeSnapshotTotals(prev.balances ?? [], kindByName, normalizeFx(prev.fx, base))
      : null

    const { data, error } = await service
      .from('finance_snapshots')
      .upsert(
        {
          snapshot_date: snap.snapshot_date ?? localTodayISO(),
          balances,
          fx,
          base_currency: base,
          liquid_base: Math.round(totals.liquid),
          liquid_secondary: Math.round(fromBase(totals.liquid, secondaryCurrencyFor(base), fx)),
          net_worth_base: Math.round(totals.netWorth),
          net_worth_secondary: Math.round(fromBase(totals.netWorth, secondaryCurrencyFor(base), fx)),
          debt_total_base: Math.round(totals.debt),
          delta_liquid_base: prevTotals ? Math.round(totals.liquid - prevTotals.liquid) : null,
          delta_net_worth_base: prevTotals ? Math.round(totals.netWorth - prevTotals.netWorth) : null,
          notes: snap.notes ?? null,
        },
        { onConflict: 'snapshot_date' },
      )
      .select()
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, snapshot: data })
  }

  // ── update_document ──
  // The extraction agent (PRP 03) writes summary fields, the markdown
  // rendition, and terminal status here. Transitions are VALIDATED, not
  // trusted: the pipeline is agent-orchestrated, so without a server-side
  // machine an agent that skips import_movements would report a green "Done"
  // over zero rows. See document-stage.ts's checkTransition.
  if (body.action === 'update_document') {
    const doc = body.document
    if (!doc?.id) return NextResponse.json({ error: 'Missing document.id' }, { status: 400 })

    const { data: current, error: readErr } = await service
      .from('finance_documents')
      .select('*')
      .eq('id', doc.id)
      .maybeSingle()
    if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 })
    if (!current) return NextResponse.json({ error: `Unknown document id: ${doc.id}` }, { status: 404 })

    const updates: Record<string, unknown> = {}

    if (doc.account !== undefined) {
      if (doc.account === null) {
        updates.account_id = null
      } else {
        const account = byName.get(doc.account.toLowerCase())
        if (!account) {
          return NextResponse.json(
            { error: `Cuenta desconocida: "${doc.account}". Cuentas válidas: ${accounts.map((a) => a.name).join(', ')}` },
            { status: 400 },
          )
        }
        updates.account_id = account.id
      }
    }
    for (const field of ['period_start', 'period_end', 'opening_balance', 'closing_balance', 'doc_type', 'account_last4'] as const) {
      if (doc[field] !== undefined) updates[field] = doc[field]
    }
    if (doc.currency !== undefined) {
      if (doc.currency !== null && !SUPPORTED_CURRENCIES.includes(doc.currency as never)) {
        return NextResponse.json({ error: `Divisa inválida: "${doc.currency}"` }, { status: 400 })
      }
      updates.currency = doc.currency
    }
    if (doc.extracted !== undefined) {
      // Merge so writing import_result doesn't discard the summary payload
      // extracted earlier in the same run (and vice versa).
      updates.extracted = { ...((current.extracted as Record<string, unknown> | null) ?? {}), ...doc.extracted }
    }
    if (doc.markdown !== undefined) {
      updates.markdown = doc.markdown
      // Stamped server-side: the client never sets this, so it can't claim a
      // rendition is fresher than it is.
      updates.markdown_generated_at = new Date().toISOString()
    }
    if (doc.error !== undefined) updates.error = doc.error

    if (doc.status !== undefined && doc.status !== current.status) {
      const merged = { ...current, ...updates } as Record<string, unknown>
      const mergedExtracted = (merged.extracted as Record<string, unknown> | null) ?? null
      const check = checkTransition({
        from: current.status as FinanceDocumentStatus,
        to: doc.status as FinanceDocumentStatus,
        willHavePeriod:
          !!merged.period_start && !!merged.period_end && merged.closing_balance != null && !!merged.currency,
        willHaveImportResult: !!mergedExtracted && 'import_result' in mergedExtracted,
        hasErrorText: typeof merged.error === 'string' && (merged.error as string).trim().length > 0,
      })
      if (!check.ok) {
        // Reject ONLY the transition — the field updates sent alongside it are
        // still applied. Discarding them looked atomic and safe, but it makes
        // the agent loop: it sends {period, status:processed}, gets refused,
        // does the import, retries with {status:processed}, and now fails for
        // a *different* reason because the period it already extracted was
        // thrown away. Saving the work and refusing only the premature status
        // is what lets the agent recover in one step.
        const fieldUpdates = { ...updates }
        if (Object.keys(fieldUpdates).length > 0) {
          await service.from('finance_documents').update(fieldUpdates).eq('id', doc.id)
        }
        return NextResponse.json(
          {
            error: check.reason,
            from: current.status,
            to: doc.status,
            fields_saved: Object.keys(fieldUpdates),
          },
          { status: 409 },
        )
      }
      updates.status = doc.status
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 })
    }

    const { data, error } = await service
      .from('finance_documents')
      .update(updates)
      .eq('id', doc.id)
      .select()
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    const { count } = await service
      .from('finance_movements')
      .select('*', { count: 'exact', head: true })
      .eq('source_document_id', doc.id)

    return NextResponse.json({ ok: true, document: toDocumentPayload(data, count ?? 0) })
  }

  // ── recompute_snapshots ──
  // Rebuilds every derived column on every close from that row's OWN raw
  // `balances` + `fx`. This is the single implementation of "re-denominate
  // history": the base-currency migration doesn't convert (it can't reach
  // installation_modules), and Settings calls this after a base change. Also
  // the repair path if a derived column is ever suspected stale.
  if (body.action === 'recompute_snapshots') {
    const base = await financeBaseCurrency()
    const { data: rows, error: readErr } = await service
      .from('finance_snapshots')
      .select('*')
      .order('snapshot_date', { ascending: true })
    if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 })

    const kindByName = new Map(accounts.map((a) => [a.name, a.kind]))
    const all = (rows ?? []) as FinanceSnapshot[]
    let updated = 0
    let prevTotals: { liquid: number; netWorth: number; debt: number } | null = null

    for (const row of all) {
      const rowFx = normalizeFx(row.fx, base)
      const totals = computeSnapshotTotals(row.balances ?? [], kindByName, rowFx)
      const { error: upErr } = await service
        .from('finance_snapshots')
        .update({
          base_currency: base,
          liquid_base: Math.round(totals.liquid),
          liquid_secondary: Math.round(fromBase(totals.liquid, secondaryCurrencyFor(base), rowFx)),
          net_worth_base: Math.round(totals.netWorth),
          net_worth_secondary: Math.round(fromBase(totals.netWorth, secondaryCurrencyFor(base), rowFx)),
          debt_total_base: Math.round(totals.debt),
          delta_liquid_base: prevTotals ? Math.round(totals.liquid - prevTotals.liquid) : null,
          delta_net_worth_base: prevTotals ? Math.round(totals.netWorth - prevTotals.netWorth) : null,
        })
        .eq('id', row.id)
      if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 })
      prevTotals = totals
      updated += 1
    }

    return NextResponse.json({ ok: true, base_currency: base, recomputed: updated })
  }

  // ── add_recurring ──
  if (body.action === 'add_recurring') {
    const rec = body.recurring
    if (!rec?.name || !rec.charge_day || !rec.amount || !rec.currency) {
      return NextResponse.json({ error: 'Missing recurring fields (name, charge_day, amount, currency)' }, { status: 400 })
    }
    const account = rec.account ? byName.get(rec.account.toLowerCase()) : null

    const { data, error } = await service
      .from('finance_recurring')
      .insert({
        name: rec.name,
        category: rec.category ?? 'suscripciones',
        periodicity: rec.periodicity ?? 'mensual',
        charge_day: rec.charge_day,
        charge_month: rec.charge_month ?? null,
        currency: rec.currency,
        amount: rec.amount,
        account_id: account?.id ?? null,
        notes: rec.notes ?? null,
      })
      .select()
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, recurring: data })
  }

  return NextResponse.json(
    { error: `Acción desconocida: "${body.action}". Válidas: add_movement, add_snapshot, add_recurring` },
    { status: 400 },
  )
}
