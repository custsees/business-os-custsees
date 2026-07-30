import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getUserRole } from '@/lib/auth-utils'
import { getModuleState, getFinanceBaseCurrency, type BaseCurrency } from '@/lib/modules'
import { checkTransition } from '@/features/finances/lib/document-stage'
import { merchantKey, merchantDisplayName } from '@/features/finances/lib/merchant-key'
import { expandUpcoming, committedWithin, daysBetween } from '@/features/finances/lib/upcoming'
import { resolvePeriod, periodCoverage, addDays } from '@/features/finances/lib/period'
import { amortize, addMonths } from '@/features/finances/lib/amortization'
import { assignOrdinals, movementFingerprint } from '@/features/finances/lib/import-fingerprint'
import { toDocumentPayload, chainIngest } from './documents/route'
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
  type FinanceSummary,
  type FinanceDocumentStatus,
  type InvestmentSubtype,
  INVESTMENT_SUBTYPES,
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

/**
 * La moneda en la que se COMPUTA todo (no cómo se muestra). PRP 01/02.
 *
 * Delega en `getFinanceBaseCurrency()` en vez de reimplementar el fallback:
 * había DOS copias de "base ausente ⇒ X" y basta con que una cambie para que
 * el GET y el resto de la app calculen en monedas distintas sin que nada falle.
 */
const financeBaseCurrency = getFinanceBaseCurrency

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

/** Account kinds the schema accepts. Mirrors the migration's check constraint. */
const VALID_ACCOUNT_KINDS = [
  'banco', 'credito', 'wallet', 'efectivo', 'revenue', 'por_cobrar',
  'inversion', 'hipoteca', 'credito_auto',
]

/** Only meaningful when `kind: 'inversion'`. Mirrors
 *  `finance_accounts_investment_subtype_check` (PRP 24). */
const VALID_INVESTMENT_SUBTYPES: readonly string[] = INVESTMENT_SUBTYPES

/** Hard cap per import call. See the comment at the call site: this is a
 *  correctness bound (ordinal scoping), not a throughput one. */
const IMPORT_MAX_ROWS = 500

/** How long a document may sit in `processing` before the sweep reclaims it. */
const STALE_CLAIM_MINUTES = 30
/** Never reclaim faster than this, whatever the caller asks for. */
const MIN_STALE_CLAIM_MINUTES = 5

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

/**
 * La cifra "en la otra moneda", o null cuando no hay otra que valga la pena.
 *
 * Bajo base USD `secondaryCurrencyFor` devuelve null (todo se muestra en
 * dólares), y entonces la columna secundaria se guarda/entrega vacía en vez de
 * arrastrar una conversión que nadie va a leer.
 */
function secondaryAmount(amountBase: number | null, base: BaseCurrency, fx: FinanceFx): number | null {
  const secondary = secondaryCurrencyFor(base)
  if (secondary === null || amountBase == null) return null
  return Math.round(fromBase(amountBase, secondary, fx))
}

/** First numeric value among `keys`. Absent/garbage reads as null, never 0. */
function pickNumber(source: Record<string, unknown> | undefined, keys: string[]): number | null {
  if (!source) return null
  for (const key of keys) {
    const v = source[key]
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v
  }
  return null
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
  // Periodo GLOBAL: recalcula toda la página (curva, KPIs, runway).
  //
  // PRP 23 le añadió periodos de CALENDARIO (?year=/&month=, ?from=&to=) al
  // rango rodante que existía (?range=30d|3m|6m|12m, que sigue siendo el
  // default). Toda la aritmética vive en `lib/period.ts` — incluyendo el
  // recorte a hoy y qué significa "el periodo anterior" según el tipo — para
  // que no haya dos implementaciones de la ventana que puedan separarse.
  const service = createServiceClient()

  const todayISO = localTodayISO()
  const period = resolvePeriod(
    {
      range: searchParams.get('range'),
      year: searchParams.get('year'),
      month: searchParams.get('month'),
      from: searchParams.get('from'),
      to: searchParams.get('to'),
    },
    todayISO,
  )
  const range = period.range
  const days = period.days
  const fromISO = period.from
  const toISO = period.to
  const prevFromISO = period.prev_from
  const prevToISO = period.prev_to

  // Filtro por cuenta (PRP 23). Server-side porque los agregados se calculan
  // AQUÍ: filtrar en el cliente dejaría los totales, la curva y el burn
  // hablando de todas las cuentas mientras la lista muestra una — la clase de
  // desacuerdo que se lee como un bug de datos.
  const accountsParam = searchParams.get('accounts')?.trim()
  const accountFilter = accountsParam
    ? new Set(accountsParam.split(',').map((s) => s.trim()).filter(Boolean))
    : null

  const [accountsRes, movementsRes, snapshotsRes, recurringRes, ledgerRes] = await Promise.all([
    service.from('finance_accounts').select('*').order('created_at'),
    service
      .from('finance_movements')
      .select('*')
      .gte('date', prevFromISO)
      .lte('date', toISO)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false }),
    service.from('finance_snapshots').select('*').order('snapshot_date', { ascending: false }).limit(24),
    service.from('finance_recurring').select('*').eq('is_active', true).order('charge_day'),
    // Todo el ledger, reducido a lo mínimo, para los totales por AÑO de la
    // comparación anual (PRP 23). Va aparte de la consulta del periodo porque
    // esa está acotada a dos ventanas: pedir "2026 vs 2025" desde ella
    // devolvería años vacíos que se dibujarían como años sin gasto.
    //
    // También da el primer movimiento del ledger, que es lo que distingue
    // "en 2025 se gastaron 28 dólares" de "de 2025 sólo tenemos 16 días".
    service
      .from('finance_movements')
      .select('date, type, amount, currency, is_correction, account_id, counter_account_id')
      .order('date', { ascending: true }),
  ])

  const firstError = accountsRes.error || movementsRes.error || snapshotsRes.error || recurringRes.error
  if (firstError) {
    return NextResponse.json({ error: firstError.message }, { status: 500 })
  }

  const accounts = (accountsRes.data ?? []) as FinanceAccount[]
  const allMovements = (movementsRes.data ?? []) as FinanceMovement[]
  // The query spans BOTH windows; split them here so every existing aggregate
  // below keeps seeing exactly the current range it always saw.
  //
  // `inFilter` mira las DOS cuentas: un pago de tarjeta vive en el checking con
  // la tarjeta como contraparte, así que filtrar sólo por `account_id` haría
  // desaparecer del todo la vista de una tarjeta.
  const inFilter = (m: FinanceMovement) =>
    !accountFilter
    || accountFilter.has(m.account_id)
    || (!!m.counter_account_id && accountFilter.has(m.counter_account_id))

  const rangeMovements = allMovements.filter((m) => m.date >= fromISO && m.date <= toISO && inFilter(m))
  const prevMovements = allMovements.filter(
    (m) => m.date >= prevFromISO && m.date <= prevToISO && inFilter(m),
  )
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

  // La moneda BASE de esta instalación (PRP 01). Ausente ⇒ USD
  // (`DEFAULT_BASE_CURRENCY`), no MXN: ver el comentario en `src/lib/modules.ts`.
  const base = await financeBaseCurrency()
  const latestFx = snapshots[0]?.fx ?? null
  const fxResult = await getLiveFx(latestFx, base)
  const fx = fxResult.fx

  // ── Totales por AÑO CALENDARIO (PRP 23) ──────────────────────────────────
  // Para la comparación anual. Cada año lleva SU PROPIA cobertura: 2025 tiene
  // 16 días de datos, y dibujarlo como una barra normal junto a 2026 se lee
  // como un salto de 110x en el gasto. La barra parcial es el punto, no un
  // detalle de estilo — por eso la cobertura viaja con el dato y no se
  // recalcula en el cliente.
  const ledgerRows = (ledgerRes.data ?? []) as FinanceMovement[]
  const ledgerInFilter = ledgerRows.filter(inFilter)
  const firstMovement = ledgerRows[0]?.date ?? null
  const yearAgg = new Map<number, { spending: number; debt: number; transfers: number }>()
  for (const m of ledgerInFilter) {
    if (m.is_correction) continue
    const year = Number(m.date.slice(0, 4))
    const entry = yearAgg.get(year) ?? { spending: 0, debt: 0, transfers: 0 }
    const amt = toBase(m.amount, m.currency, fx)
    if (m.type === 'gasto') entry.spending += amt
    else if (m.type === 'pago_deuda') entry.debt += amt
    else if (m.type === 'transferencia' || m.type === 'prestamo') entry.transfers += amt
    yearAgg.set(year, entry)
  }
  const spendingByYear = [...yearAgg.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, v]) => {
      const yearPeriod = resolvePeriod({ year: String(year) }, todayISO)
      const cov = periodCoverage(yearPeriod, firstMovement)
      return {
        year,
        spending_base: Math.round(v.spending),
        debt_payments_base: Math.round(v.debt),
        transfers_base: Math.round(v.transfers),
        covered_days: cov.covered_days,
        period_days: cov.period_days,
        partial: cov.partial,
      }
    })

  // ── Balance del último cierre: deuda, inversiones, líquido ────────────────
  // Los cierres guardan cifras YA calculadas en la base que estaba vigente
  // entonces (columna base_currency). Si esa base ya no es la actual, esas
  // cifras están en otra moneda: se recalculan aquí desde los `balances` +
  // `fx` CRUDOS del propio cierre, que son la verdad. Por eso las columnas
  // derivadas son caché reconstruible, no fuente de verdad.
  const latest = snapshots[0] ?? null
  const kindByAccountName = new Map(accounts.map((a) => [a.name, a.kind]))
  const subtypeByAccountName = new Map(
    accounts.map((a) => [a.name, (a.investment_subtype ?? null) as InvestmentSubtype | null]),
  )
  const isLiabilityKind = (kind: string | undefined) =>
    !!kind && (LIABILITY_KINDS as readonly string[]).includes(kind)

  let debtTotalBase = 0
  let latestSnapshotLiquidBase: number | null = null
  let latestNetWorthBase: number | null = null
  let latestDeltaLiquidBase: number | null = null
  const debts: { account: string; kind: FinanceAccount['kind']; balance_base: number }[] = []
  const investments: { account: string; balance_base: number; subtype: InvestmentSubtype | null }[] = []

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
        investments.push({ account: b.account, balance_base: amount, subtype: subtypeByAccountName.get(b.account) ?? null })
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
  // La banda de salidas (PRP 23): tres clases de dinero que sale, contadas por
  // separado y NUNCA sumadas. Un pago a la tarjeta no es gasto — el gasto son
  // las compras que esa tarjeta pagó, y cuando el estado de la tarjeta también
  // esté importado, sumarlas contaría el mismo dinero dos veces. Pero tampoco
  // se puede esconder: en esta instalación el 94% de lo que sale es pago de
  // deuda, y una pantalla que sólo enseña "gasto" describe el 6% del dinero.
  let debtPaymentsRange = 0
  let transfersRange = 0

  for (const m of rangeMovements) {
    if (m.is_correction) continue
    const amt = toBase(m.amount, m.currency, fx)
    if (m.type === 'pago_deuda') debtPaymentsRange += amt
    else if (m.type === 'transferencia' || m.type === 'prestamo') transfersRange += amt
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
  // Recorre `days` desde `fromISO`, que ya viene recortado a hoy: un año en
  // curso dibuja hasta hoy, no 365 puntos con cinco meses planos que se leen
  // como "dejé de gastar en agosto".
  const series: SeriesPoint[] = []
  let cumIncome = 0
  let cumExpense = 0
  for (let i = 0; i < days; i++) {
    const key = addDays(fromISO, i)
    cumIncome += incomeByDay.get(key) ?? 0
    cumExpense += expenseByDay.get(key) ?? 0
    series.push({ date: key, income_base: Math.round(cumIncome), expense_base: Math.round(cumExpense) })
  }

  // ── PRP 07: comparison, commitments, savings rate, payoff ────────────────

  // Prior window, same shape. Sorted by largest CHANGE downstream: a category
  // that is always big is not news; the mover is the story.
  const prevByCategory = new Map<string, CategoryTotal>()
  let burnPrevRange = 0
  let incomePrevRange = 0
  for (const m of prevMovements) {
    if (m.is_correction) continue
    const amt = toBase(m.amount, m.currency, fx)
    if (m.type === 'gasto') {
      burnPrevRange += amt
      const key = m.category ?? 'otros'
      const entry = prevByCategory.get(key) ?? { category: key, total_base: 0, count: 0 }
      entry.total_base += amt
      entry.count += 1
      prevByCategory.set(key, entry)
    } else if (m.type === 'ingreso') {
      incomePrevRange += amt
    }
  }

  // Savings rate. `null` (rendered as "—") when there is no income: a
  // divide-by-zero must never reach the screen as a real-looking 0%.
  const savingsRate = incomeRange > 0 ? (incomeRange - burnRange) / incomeRange : null
  const savingsRatePrev = incomePrevRange > 0 ? (incomePrevRange - burnPrevRange) / incomePrevRange : null

  // What is already committed. Pure expansion of the recurring rows against
  // FINANCE_TZ "today" — see upcoming.ts for the month-length trap.
  const accountNameById = new Map(accounts.map((a) => [a.id, a.name]))
  const upcoming = expandUpcoming(recurring, todayISO, 90, accountNameById)
  const toBaseFn = (amount: number, currency: string) => toBase(amount, currency, fx)
  const committed30 = committedWithin(upcoming, todayISO, 30, toBaseFn)
  const committed60 = committedWithin(upcoming, todayISO, 60, toBaseFn)

  // Debt payoff, only where a statement actually supplied the numbers. A
  // projection built on a guessed rate looks authoritative and is off by years,
  // so a missing rate stays missing.
  const payoffs: FinanceSummary['payoffs'] = []
  if (latest) {
    const { data: docRows } = await service
      .from('finance_documents')
      .select('account_id, extracted, period_end')
      .eq('status', 'processed')
      .not('account_id', 'is', null)
      .order('period_end', { ascending: false })
    const latestDocByAccount = new Map<string, Record<string, unknown>>()
    for (const d of docRows ?? []) {
      const id = d.account_id as string
      if (!latestDocByAccount.has(id)) latestDocByAccount.set(id, (d.extracted as Record<string, unknown>) ?? {})
    }
    const idByName = new Map(accounts.map((a) => [a.name, a.id]))
    for (const debt of debts) {
      const accountId = idByName.get(debt.account)
      const extracted = accountId ? latestDocByAccount.get(accountId) : undefined
      // Accept the canonical keys and the Spanish ones the ingestion skill
      // emits today; a rate under an unexpected key reads as absent, which is
      // the safe direction.
      const rate = pickNumber(extracted, ['rate_annual_pct', 'tasa_anual_ordinaria', 'tasa_anual_fija', 'tasa_anual'])
      const payment = pickNumber(extracted, ['payment', 'pago_minimo', 'total_mensualidad', 'mensualidad'])
      if (rate == null || payment == null) {
        payoffs.push({ account: debt.account, balance_base: debt.balance_base, missing: rate == null ? 'rate' : 'payment' })
        continue
      }
      const result = amortize({ balance: debt.balance_base, annualRatePct: rate, payment })
      if (!result.ok) {
        payoffs.push({ account: debt.account, balance_base: debt.balance_base, annual_rate_pct: rate, payment_base: payment, never: true })
        continue
      }
      payoffs.push({
        account: debt.account,
        balance_base: debt.balance_base,
        annual_rate_pct: rate,
        payment_base: payment,
        months: result.periods,
        payoff_date: addMonths(todayISO, result.periods),
        total_interest_base: Math.round(result.totalInterest),
      })
    }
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
      /** El periodo resuelto tal cual (PRP 23) — el cliente etiqueta con esto. */
      period,
      /** Hasta dónde llega el ledger dentro de ese periodo. */
      coverage: periodCoverage(period, firstMovement),
      spending_by_year: spendingByYear,
      /** Las cuentas por las que se filtró, o null = todas. */
      account_filter: accountFilter ? [...accountFilter] : null,
      fx,
      fx_at: fxResult.at,
      fx_stale: fxResult.stale,
      base_currency: base,
      burn_range_base: Math.round(burnRange),
      income_range_base: Math.round(incomeRange),
      cashflow_range_base: Math.round(incomeRange - burnRange),
      // Los otros dos tercios de la banda de salidas. Van sueltos, no dentro de
      // un objeto "outflows" junto a burn, justamente para que nadie los sume.
      debt_payments_range_base: Math.round(debtPaymentsRange),
      transfers_range_base: Math.round(transfersRange),
      burn_by_category: [...burnByCategory.values()].sort((a, b) => b.total_base - a.total_base),
      burn_by_category_prev: [...prevByCategory.values()].sort((a, b) => b.total_base - a.total_base),
      burn_prev_range_base: Math.round(burnPrevRange),
      income_prev_range_base: Math.round(incomePrevRange),
      savings_rate: savingsRate,
      savings_rate_prev: savingsRatePrev,
      upcoming_charges: upcoming.map((c) => ({ ...c, amount_base: Math.round(toBaseFn(c.amount, c.currency)) })),
      committed_30_base: Math.round(committed30),
      committed_60_base: Math.round(committed60),
      payoffs,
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
            liquid_secondary: secondaryAmount(latestSnapshotLiquidBase, base, fx),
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

interface ImportMovementRow {
  date?: string
  type?: string
  amount?: number
  currency?: string
  description?: string
  /** The brand behind the line, named by the model — see the rule-key comment. */
  merchant?: string
  category?: string
  counter_account?: string
}

interface ImportMovementsBody {
  document_id: string
  account?: string
  movements: ImportMovementRow[]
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
    import?: ImportMovementsBody
    document_id?: string
    older_than_minutes?: number
    rule?: { movement_id?: string; merchant_key?: string; category: string; apply_to_past?: boolean }
    account?: {
      name?: string; owner?: string; kind?: string; currency?: string; account_last4?: string
      investment_subtype?: string; notes?: string
    }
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
          liquid_secondary: secondaryAmount(totals.liquid, base, fx),
          net_worth_base: Math.round(totals.netWorth),
          net_worth_secondary: secondaryAmount(totals.netWorth, base, fx),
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

    // ── Chain to the next document ────────────────────────────────────────
    // The skill deliberately processes ONE document per turn, because a turn
    // that loops over five statements exceeds its timeout and dies partway,
    // orphaning rows in `processing`. That bound only works if something fires
    // the next turn — otherwise a batch drains at one document per sweep.
    // PRP 03 specified this and it was missed; found when seven real statements
    // stalled six deep behind one processed document.
    if (updates.status === 'processed' || updates.status === 'error') {
      const { count: pending } = await service
        .from('finance_documents')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'uploaded')
      if ((pending ?? 0) > 0) chainIngest()
    }

    return NextResponse.json({ ok: true, document: toDocumentPayload(data, count ?? 0) })
  }

  // ── claim_document ──
  // "One worker per document", enforced by the database rather than hoped for.
  // Two triggers exist (auto-start on upload + the sweep cron), so an upload
  // arriving mid-sweep can hand the same document to two turns. Reading the
  // list and then writing status='processing' from here leaves a gap both
  // workers pass through; the SQL function's own WHERE clause is the mutual
  // exclusion. The loser gets `claimed: false` and moves on — deliberately not
  // an error, because losing a race is normal, not a failure.
  if (body.action === 'claim_document') {
    if (!body.document_id) return NextResponse.json({ error: 'Missing document_id' }, { status: 400 })
    const { data, error } = await service.rpc('claim_finance_document', { p_id: body.document_id })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    const row = Array.isArray(data) ? data[0] : null
    if (!row) {
      const { data: current } = await service
        .from('finance_documents')
        .select('id, status')
        .eq('id', body.document_id)
        .maybeSingle()
      return NextResponse.json({
        ok: true,
        claimed: false,
        reason: current
          ? `Document is "${current.status}", not "uploaded" — another worker claimed it or it is already done.`
          : 'Document not found.',
        status: current?.status ?? null,
      })
    }
    return NextResponse.json({ ok: true, claimed: true, document: toDocumentPayload(row, 0, undefined, true) })
  }

  // ── release_stale_documents ──
  // A document that reached `processing` and then lost its turn — daemon
  // restart, turn timeout, redeploy mid-run — is in a state nothing reclaims,
  // because the sweep only looks for `uploaded`. Without this, one crash
  // orphans a statement permanently and the UI spins forever. The sweep calls
  // this first, and the response names what it reset so the run can say so out
  // loud instead of silently rewriting state.
  if (body.action === 'release_stale_documents') {
    // Floor of 5 minutes, not 1. A tiny threshold doesn't "recover faster" — it
    // yanks a document out from under a turn that is still working on it, and
    // the second worker then races the first. Demonstrated the hard way while
    // debugging a stuck import: a 1-minute release reset a document mid-run.
    // Anything under 5 minutes is a mistake, so it is clamped rather than
    // honoured.
    const requested =
      typeof body.older_than_minutes === 'number' && body.older_than_minutes > 0
        ? Math.floor(body.older_than_minutes)
        : STALE_CLAIM_MINUTES
    const minutes = Math.max(requested, MIN_STALE_CLAIM_MINUTES)
    const { data, error } = await service.rpc('release_stale_finance_documents', {
      p_older_than_minutes: minutes,
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[]
    return NextResponse.json({
      ok: true,
      released: rows.length,
      older_than_minutes: minutes,
      ...(requested < minutes ? { clamped_from: requested } : {}),
      documents: rows.map((r) => ({ id: r.id as string, file_name: r.file_name as string })),
    })
  }

  // ── import_movements ──
  // A statement's transactions become ledger rows here (PRP 03). Three things
  // this owns that the agent must NOT: the dedup fingerprint, the ordinal
  // inside it, and the merchant→category decision. Each of them is a place
  // where trusting the model would produce plausible wrong numbers.
  if (body.action === 'import_movements') {
    const imp = body.import
    if (!imp?.document_id) return NextResponse.json({ error: 'Missing import.document_id' }, { status: 400 })
    if (!Array.isArray(imp.movements)) {
      return NextResponse.json({ error: 'import.movements must be an array' }, { status: 400 })
    }
    if (imp.movements.length > IMPORT_MAX_ROWS) {
      // Not a throughput limit — a correctness one. Ordinals are scoped to one
      // call (see import-fingerprint.ts), so splitting a document across calls
      // would restart them and make the continuation look like a re-send, whose
      // identical rows get skipped as duplicates. Fail loudly instead.
      return NextResponse.json(
        {
          error:
            `Too many rows (${imp.movements.length}). A document's transactions must arrive in ONE call ` +
            `(max ${IMPORT_MAX_ROWS}) so duplicate detection stays correct. Split the statement into ` +
            `separate documents instead of splitting the import.`,
        },
        { status: 400 },
      )
    }

    const { data: docRow, error: docErr } = await service
      .from('finance_documents')
      .select('id, account_id, currency, extracted')
      .eq('id', imp.document_id)
      .maybeSingle()
    if (docErr) return NextResponse.json({ error: docErr.message }, { status: 500 })
    if (!docRow) return NextResponse.json({ error: `Unknown document id: ${imp.document_id}` }, { status: 404 })

    let account: FinanceAccount | null = null
    if (imp.account) {
      account = byName.get(imp.account.toLowerCase()) ?? null
      if (!account) {
        return NextResponse.json(
          { error: `Cuenta desconocida: "${imp.account}". Cuentas válidas: ${accounts.map((a) => a.name).join(', ')}` },
          { status: 400 },
        )
      }
    } else if (docRow.account_id) {
      account = accounts.find((a) => a.id === docRow.account_id) ?? null
    }
    if (!account) {
      return NextResponse.json(
        {
          error:
            'This import needs an account. Pass `account` by name, or set the document\'s account first ' +
            'with update_document. Never guess — an import filed under the wrong account is worse than none.',
        },
        { status: 400 },
      )
    }

    const defaultCurrency = (docRow.currency as string | null) ?? account.currency
    const validTypes = ['gasto', 'ingreso', 'transferencia', 'prestamo', 'pago_deuda', 'ajuste']

    interface PreparedRow {
      index: number
      date: string
      type: string
      amount: number
      currency: string
      description: string | null
      category: string | null
      counterAccountId: string | null
      /** Rule key — see the block comment above the rules section. */
      key: string
      /** Label for a newly created rule. */
      label: string
    }

    const prepared: PreparedRow[] = []
    /** Row rejected: it is NOT in the ledger. */
    const errors: { row: number; description?: string; reason: string }[] = []
    /** Row imported, but with something the caller should know about. */
    const warnings: { row: number; description?: string; note: string }[] = []

    imp.movements.forEach((row, index) => {
      const description = typeof row.description === 'string' ? row.description.trim() : ''
      const reject = (reason: string) => errors.push({ row: index, description: description || undefined, reason })

      const date = typeof row.date === 'string' ? row.date.slice(0, 10) : ''
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return reject(`Fecha inválida: "${row.date}" (se espera YYYY-MM-DD)`)
      const type = row.type ?? ''
      if (!validTypes.includes(type)) return reject(`Tipo inválido: "${type}". Válidos: ${validTypes.join(', ')}`)
      if (!(typeof row.amount === 'number' && Number.isFinite(row.amount) && row.amount > 0)) {
        return reject('amount debe ser número > 0 (el signo lo determina `type`, no el monto)')
      }
      const currency = row.currency ?? defaultCurrency
      if (!SUPPORTED_CURRENCIES.includes(currency as never)) return reject(`Divisa inválida: "${currency}"`)

      let counterAccountId: string | null = null
      if (row.counter_account) {
        const counter = byName.get(row.counter_account.toLowerCase())
        if (!counter) return reject(`Cuenta contraparte desconocida: "${row.counter_account}"`)
        counterAccountId = counter.id
      }
      if (['transferencia', 'prestamo', 'pago_deuda'].includes(type) && !counterAccountId) {
        return reject(`Tipo "${type}" requiere counter_account (la cuenta del otro lado del movimiento)`)
      }

      // An unknown category costs the row its classification, never its place
      // in the ledger: dropping a real transaction over a taxonomy mismatch
      // would silently understate spending.
      let category = row.category ?? null
      if (category) {
        const canon = type === 'ingreso' ? INCOME_SOURCES : EXPENSE_CATEGORIES
        if (!(canon as readonly string[]).includes(category)) {
          warnings.push({
            row: index,
            description: description || undefined,
            note: `Categoría "${category}" no es canónica; se importó sin categoría. Válidas: ${canon.join(', ')}`,
          })
          category = null
        }
      }

      prepared.push({
        index,
        date,
        type,
        amount: row.amount as number,
        currency,
        description: description || null,
        category,
        counterAccountId,
        // The rule key comes from the MERCHANT when the caller named one, and
        // falls back to the description otherwise. See the rules block below
        // for why this is not the same input as the dedup fingerprint's.
        key: merchantKey(row.merchant?.trim() || description),
        label: row.merchant?.trim() || merchantDisplayName(merchantKey(description)),
      })
    })

    // Ordinals, then fingerprints. Computed here and never accepted from the
    // caller: an agent that re-parses a PDF and reorders rows would otherwise
    // break idempotency.
    const fpInputs = prepared.map((p) => ({
      accountId: account.id,
      date: p.date,
      amount: p.amount,
      description: p.description,
    }))
    const ordinals = assignOrdinals(fpInputs)
    const refs = fpInputs.map((input, i) => movementFingerprint(input, ordinals[i]))

    // Cross-document dedup only: this document's own prior rows are cleared
    // above on a re-import, so what remains here is genuinely "another
    // statement already recorded this charge" (overlapping periods, a reissued
    // statement).
    let existingRefs = new Set<string>()
    if (refs.length > 0) {
      const { data: dupRows, error: dupErr } = await service
        .from('finance_movements')
        .select('external_ref')
        .in('external_ref', refs)
        .neq('source_document_id', imp.document_id)
      if (dupErr) return NextResponse.json({ error: dupErr.message }, { status: 500 })
      existingRefs = new Set((dupRows ?? []).map((r) => r.external_ref as string))
    }

    const fresh = prepared.filter((_, i) => !existingRefs.has(refs[i]))
    const skippedDuplicates = prepared.length - fresh.length

    // ── Categorization rules: decide once per merchant, not once per statement.
    //
    // The rule key is keyed on the MERCHANT the caller named, not on the raw
    // statement line — and this is the one place where the rule key and the
    // dedup fingerprint deliberately take different inputs.
    //
    // Found in live QA: "STARBUCKS #1234 CDMX" and "STARBUCKS #9987 POLANCO"
    // normalize to different keys, because real statements append the branch.
    // Result was Starbucks in `comida` one month and `otros` the next — exactly
    // the drift this table exists to prevent. No normalizer can fix it: nothing
    // structural separates that pair from "UBER TRIP" / "UBER EATS", which must
    // NOT merge. Only knowledge of the brand does, and the model reading the
    // statement has it.
    //
    // The fingerprint keeps using the literal description, because dedup must
    // be tied to what the statement actually says — never to a model judgment
    // that could vary between runs and silently re-import a month.
    const keys = [...new Set(fresh.map((p) => p.key).filter(Boolean))]
    const ruleByKey = new Map<string, { category: string; source: string; hit_count: number }>()
    if (keys.length > 0) {
      const { data: ruleRows, error: ruleErr } = await service
        .from('finance_category_rules')
        .select('merchant_key, category, source, hit_count')
        .in('merchant_key', keys)
      if (ruleErr) return NextResponse.json({ error: ruleErr.message }, { status: 500 })
      for (const r of ruleRows ?? []) {
        ruleByKey.set(r.merchant_key as string, {
          category: r.category as string,
          source: r.source as string,
          hit_count: (r.hit_count as number) ?? 0,
        })
      }
    }

    const newRules: { merchant_key: string; display_name: string; category: string; source: string }[] = []
    const ruleHits = new Map<string, number>()
    let rulesApplied = 0

    for (const p of fresh) {
      if (!p.key) continue
      const rule = ruleByKey.get(p.key)
      if (rule) {
        // Deterministic: the stored decision wins over this run's suggestion.
        // A 'user' rule especially — a human correction is the end of the
        // discussion for that merchant.
        p.category = rule.category
        rulesApplied += 1
        ruleHits.set(p.key, (ruleHits.get(p.key) ?? 0) + 1)
      } else if (p.category) {
        newRules.push({
          merchant_key: p.key,
          display_name: p.label,
          category: p.category,
          source: 'agent',
        })
        // Seed the map so a second row for the same merchant in this batch
        // reuses the decision instead of queueing a duplicate rule.
        ruleByKey.set(p.key, { category: p.category, source: 'agent', hit_count: 0 })
      }
      // No rule and no suggested category ⇒ imported uncategorized. We do NOT
      // invent a rule from nothing; an empty guess remembered forever is worse
      // than an empty category.
    }

    if (newRules.length > 0) {
      // ignoreDuplicates so a concurrent import (or an existing 'user' rule
      // that appeared between the read and here) is never overwritten.
      const { error: ruleInsertErr } = await service
        .from('finance_category_rules')
        .upsert(newRules, { onConflict: 'merchant_key', ignoreDuplicates: true })
      if (ruleInsertErr) return NextResponse.json({ error: ruleInsertErr.message }, { status: 500 })
    }

    const refByIndex = new Map(prepared.map((p, i) => [p.index, refs[i]]))
    const rows = fresh.map((p) => ({
      date: p.date,
      type: p.type,
      account_id: account.id,
      counter_account_id: p.counterAccountId,
      currency: p.currency,
      amount: p.amount,
      category: p.category,
      note: p.description,
      registered_by: 'import',
      // The key the rule was actually filed under. Stored because it can no
      // longer be re-derived: `note` holds the raw statement line, and
      // normalizing that gives a different key than the merchant name did.
      merchant_key: p.key || null,
      source_document_id: imp.document_id,
      external_ref: refByIndex.get(p.index),
    }))

    // ── Re-import replaces this document's rows ────────────────────────────
    // Dedup fingerprints the LITERAL description, on purpose. But a re-run
    // re-reads the PDF, and the model can describe the same line differently
    // between passes — seen live: one pass wrote "Real Time Payment Credit Recd
    // From Aba/Contr Bnk-114094384", the next wrote "...From Xoom Ref:
    // 78DC55D2Ed7011F" for the same 0.01 deposit. Different descriptions,
    // different fingerprints, so dedup let both in and the statement no longer
    // reconciled.
    //
    // Loosening the fingerprint is the wrong fix: it would re-break the case
    // the ordinal exists for (two genuinely identical same-day charges must
    // BOTH import). The right fix is scope. A document's movements are wholly
    // derived from that document, so re-importing it should make the ledger
    // MATCH the new parse rather than union two parses of the same page.
    //
    // Safe because the one-call contract already forbids splitting a document
    // across calls, and category corrections survive: they live as `user` rules
    // and are re-applied on the way back in.
    const alreadyImported = (docRow.extracted as Record<string, unknown> | null)?.import_result != null
    let replaced = 0
    if (alreadyImported) {
      const { data: old } = await service
        .from('finance_movements')
        .select('id')
        .eq('source_document_id', imp.document_id)
      replaced = old?.length ?? 0
      if (replaced > 0) {
        await service.from('finance_movements').delete().eq('source_document_id', imp.document_id)
      }
    }

    let imported = 0
    if (rows.length > 0) {
      const { data: inserted, error: insertErr } = await service
        .from('finance_movements')
        .insert(rows)
        .select('id')
      if (insertErr) return NextResponse.json({ error: insertErr.message }, { status: 500 })
      imported = inserted?.length ?? 0
    }

    // Counter bumps are best-effort read-modify-write. A lost increment under
    // concurrency costs an analytics number, not a ledger fact.
    for (const [key, hits] of ruleHits) {
      const current = ruleByKey.get(key)
      await service
        .from('finance_category_rules')
        .update({ hit_count: (current?.hit_count ?? 0) + hits, last_applied_at: new Date().toISOString() })
        .eq('merchant_key', key)
    }

    // The server records what actually happened, so the state machine's
    // "processed needs an import result" gate can't be satisfied by an agent
    // simply asserting it was.
    const importResult = {
      imported,
      replaced,
      skipped_duplicates: skippedDuplicates,
      errors: errors.length,
      warnings: warnings.length,
      at: new Date().toISOString(),
    }
    await service
      .from('finance_documents')
      .update({
        extracted: { ...((docRow.extracted as Record<string, unknown> | null) ?? {}), import_result: importResult },
        ...(docRow.account_id ? {} : { account_id: account.id }),
      })
      .eq('id', imp.document_id)

    return NextResponse.json({
      ok: true,
      document_id: imp.document_id,
      account: account.name,
      imported,
      /** Rows this document had before a re-import, now superseded. */
      replaced,
      skipped_duplicates: skippedDuplicates,
      rules_applied: rulesApplied,
      rules_created: newRules.length,
      errors,
      warnings,
    })
  }

  // ── set_category_rule ──
  // The human half of PRP 03's categorization rules. A correction here is
  // permanent for that merchant — the agent never overwrites a `user` rule —
  // so one fix settles the merchant instead of one row. The UI says so, because
  // a user who thinks they're fixing a single row will re-fix it every month.
  if (body.action === 'set_category_rule') {
    const rule = body.rule
    if (!rule?.category) return NextResponse.json({ error: 'Missing rule.category' }, { status: 400 })

    let key = rule.merchant_key?.trim() ?? ''
    let movementType = 'gasto'
    if (!key && rule.movement_id) {
      const { data: mv } = await service
        .from('finance_movements')
        .select('merchant_key, note, type')
        .eq('id', rule.movement_id)
        .maybeSingle()
      if (!mv) return NextResponse.json({ error: `Unknown movement id: ${rule.movement_id}` }, { status: 404 })
      movementType = (mv.type as string) ?? 'gasto'
      // Prefer the key the import actually applied; fall back to normalizing
      // the description for rows captured conversationally (which have none).
      key = (mv.merchant_key as string | null) ?? merchantKey(mv.note as string | null)
    }
    if (!key) {
      return NextResponse.json(
        { error: 'Could not determine which merchant this rule is for. Pass merchant_key or a movement_id.' },
        { status: 400 },
      )
    }

    const canon = movementType === 'ingreso' ? INCOME_SOURCES : EXPENSE_CATEGORIES
    if (!(canon as readonly string[]).includes(rule.category)) {
      return NextResponse.json(
        { error: `Categoría inválida: "${rule.category}". Canónicas: ${canon.join(', ')}` },
        { status: 400 },
      )
    }

    const { error: upErr } = await service
      .from('finance_category_rules')
      .upsert(
        {
          merchant_key: key,
          display_name: merchantDisplayName(key),
          category: rule.category,
          source: 'user',
          last_applied_at: new Date().toISOString(),
        },
        { onConflict: 'merchant_key' },
      )
    if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 })

    // Conversationally-captured movements carry no `merchant_key` — only
    // imports write it. Without backfilling it here, a correction made from
    // such a row matches nothing: the user ticks "apply to past", sees
    // "0 updated", and the rule never governs that row again either. Found in
    // QA doing exactly that. So: stamp the key onto every unkeyed movement
    // whose description normalizes to it, which also lines those rows up with
    // future imports.
    const { data: unkeyed } = await service
      .from('finance_movements')
      .select('id, note')
      .is('merchant_key', null)
    const backfillIds = (unkeyed ?? [])
      .filter((m) => merchantKey(m.note as string | null) === key)
      .map((m) => m.id as string)
    if (backfillIds.length > 0) {
      await service.from('finance_movements').update({ merchant_key: key }).in('id', backfillIds)
    }

    // Re-categorizing PAST movements is offered, never automatic. It's a
    // deliberate carve-out from append-only: `category` is classification
    // metadata, not money — amount, date, account and type are untouched, and
    // corrections to THOSE still go through is_correction. See docs/FINANCES.md.
    let updated = 0
    if (rule.apply_to_past) {
      const { data: rows, error: reErr } = await service
        .from('finance_movements')
        .update({ category: rule.category })
        .eq('merchant_key', key)
        .select('id')
      if (reErr) return NextResponse.json({ error: reErr.message }, { status: 500 })
      updated = rows?.length ?? 0
    }

    return NextResponse.json({ ok: true, merchant_key: key, category: rule.category, updated_movements: updated })
  }

  // ── create_account ──
  // Accounts used to be creatable only by hand in the SQL editor, which turned
  // out to be a dead end for the whole pipeline: with zero accounts, the agent
  // correctly refuses to guess which account a statement belongs to, and
  // import_movements correctly refuses to import without one — so a perfectly
  // extracted statement had nowhere to go and no way for the agent to fix it.
  // "The agent is the operator" has to include creating the thing it operates.
  if (body.action === 'create_account') {
    const acc = body.account
    if (!acc?.name?.trim()) return NextResponse.json({ error: 'Missing account.name' }, { status: 400 })
    if (!VALID_ACCOUNT_KINDS.includes(acc.kind ?? '')) {
      return NextResponse.json(
        { error: `Tipo de cuenta inválido: "${acc.kind}". Válidos: ${VALID_ACCOUNT_KINDS.join(', ')}` },
        { status: 400 },
      )
    }
    if (!SUPPORTED_CURRENCIES.includes((acc.currency ?? '') as never)) {
      return NextResponse.json({ error: `Divisa inválida: "${acc.currency}"` }, { status: 400 })
    }
    // Subtype only makes sense on an investment account — same shape as the
    // kind/currency checks above, mirrored by the DB check constraint (PRP 24).
    const subtype = acc.investment_subtype as InvestmentSubtype | undefined
    if (subtype != null) {
      if (acc.kind !== 'inversion') {
        return NextResponse.json(
          { error: `investment_subtype solo aplica a kind: "inversion", no a "${acc.kind}"` },
          { status: 400 },
        )
      }
      if (!VALID_INVESTMENT_SUBTYPES.includes(subtype)) {
        return NextResponse.json(
          { error: `investment_subtype inválido: "${subtype}". Válidos: ${VALID_INVESTMENT_SUBTYPES.join(', ')}` },
          { status: 400 },
        )
      }
    }
    // Only the last four, ever. The full number must not reach this table.
    const last4 = acc.account_last4?.replace(/\D/g, '').slice(-4) || null

    const existing = byName.get(acc.name.trim().toLowerCase())
    if (existing) {
      // Not an error: an agent re-running an ingest shouldn't fail because the
      // account it needs already exists.
      return NextResponse.json({ ok: true, created: false, account: existing })
    }

    const { data, error } = await service
      .from('finance_accounts')
      .insert({
        name: acc.name.trim(),
        owner: acc.owner?.trim() || 'familia',
        kind: acc.kind,
        currency: acc.currency,
        account_last4: last4,
        investment_subtype: subtype ?? null,
        notes: acc.notes ?? null,
      })
      .select()
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, created: true, account: data })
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
          liquid_secondary: secondaryAmount(totals.liquid, base, rowFx),
          net_worth_base: Math.round(totals.netWorth),
          net_worth_secondary: secondaryAmount(totals.netWorth, base, rowFx),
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
    {
      error:
        `Acción desconocida: "${body.action}". Válidas: add_movement, add_snapshot, add_recurring, ` +
        `update_document, claim_document, release_stale_documents, import_movements, ` +
        `set_category_rule, create_account, recompute_snapshots`,
    },
    { status: 400 },
  )
}
