import type { BaseCurrency } from '@/lib/modules'
import type { ResolvedPeriod, PeriodCoverage } from '../lib/period'

type FinanceCurrency = 'MXN' | 'USD' | 'EUR'
type FinanceAccountKind =
  | 'banco'
  | 'credito'
  | 'wallet'
  | 'efectivo'
  | 'revenue'
  | 'por_cobrar'
  | 'inversion'
  | 'hipoteca'
  | 'credito_auto'
type FinanceMovementType = 'gasto' | 'ingreso' | 'transferencia' | 'prestamo' | 'pago_deuda' | 'ajuste'

/** Kinds whose balance is money OWED, not money held. Mirrors the generated
 *  `is_liability` column — keep the two in sync if either changes. */
export const LIABILITY_KINDS: FinanceAccountKind[] = ['credito', 'hipoteca', 'credito_auto']

/**
 * Sub-classification for `kind: 'inversion'` accounts only (PRP 24). Mirrors
 * `finance_accounts_investment_subtype_check` — keep the two in sync.
 */
export const INVESTMENT_SUBTYPES = [
  '401k', 'roth_401k', 'ira', 'roth_ira', 'hsa', 'brokerage', 'crypto', 'otro',
] as const
export type InvestmentSubtype = (typeof INVESTMENT_SUBTYPES)[number]

// Categorías canónicas de gasto. Edítalas a tu gusto: el API valida contra esta
// lista, así que agente y UI siempre hablan el mismo vocabulario.
export const EXPENSE_CATEGORIES = [
  'vivienda',
  'comida',
  'despensa',
  'transporte',
  'viajes',
  'salud',
  'suscripciones',
  'equipo-tech',
  'educacion',
  'familia',
  'negocio-ops',
  // Statement-driven categories (PRP 02/03): loan statements split a payment
  // into interest (an expense) and principal (a debt payment, not an expense).
  'intereses',
  'comisiones',
  'inversiones',
  'otros',
] as const

// Fuentes canónicas de ingreso. Mismo trato: edítalas a tu realidad.
export const INCOME_SOURCES = ['ventas', 'salario', 'freelance', 'inversiones', 'otros'] as const

export interface FinanceAccount {
  id: string
  name: string
  owner: string // texto libre: quién es el dueño de la cuenta (tú, tu pareja, compartida...)
  kind: FinanceAccountKind
  currency: FinanceCurrency
  is_active: boolean
  /** Generated in Postgres from `kind`; read-only here. */
  is_liability?: boolean
  /** Masked identifier — last 4 digits only, never the full account number. */
  account_last4?: string | null
  /** Only meaningful when `kind === 'inversion'` (PRP 24); null otherwise. */
  investment_subtype?: InvestmentSubtype | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface FinanceMovement {
  id: string
  date: string
  type: FinanceMovementType
  account_id: string
  counter_account_id: string | null
  currency: FinanceCurrency
  amount: number
  counter_currency: FinanceCurrency | null
  counter_amount: number | null
  category: string | null
  note: string | null
  registered_by: string
  is_correction: boolean
  corrects_movement_id: string | null
  /** Set when this row was imported from a statement (PRP 03) — the provenance
   *  that makes an import traceable and correctable. */
  source_document_id?: string | null
  external_ref?: string | null
  /** The merchant key the categorization rule was filed under (PRP 06). Only
   *  imports write it; a user correction backfills it for captured rows. */
  merchant_key?: string | null
  created_at: string
  // joined server-side
  account_name?: string
  counter_account_name?: string
}

export interface SnapshotBalance {
  account: string
  currency: FinanceCurrency
  balance: number
}

/**
 * Exchange rates for one point in time, keyed BY CURRENCY against the base.
 * `rates[c]` = how many base units one unit of `c` is worth, so the base's own
 * rate is always 1.
 *
 * Rows written before PRP 02 carry the old MXN-shaped object
 * ({usd_mxn, eur_mxn, eur_usd}); read those through `normalizeFx` rather than
 * rewriting history's rate records.
 */
export interface FinanceFx {
  base: BaseCurrency
  rates: Record<string, number>
  /** Legacy MXN-shaped fields, still present on pre-PRP-02 snapshot rows. */
  usd_mxn?: number
  eur_mxn?: number
  eur_usd?: number
}

export interface FinanceSnapshot {
  id: string
  snapshot_date: string
  balances: SnapshotBalance[]
  fx: FinanceFx
  /** Which currency this row's `*_base` figures are denominated in. */
  base_currency: BaseCurrency
  liquid_base: number | null
  liquid_secondary: number | null
  net_worth_base: number | null
  net_worth_secondary: number | null
  debt_total_base: number
  delta_liquid_base: number | null
  delta_net_worth_base: number | null
  notes: string | null
  created_at: string
}

export interface FinanceRecurring {
  id: string
  name: string
  category: string
  periodicity: 'mensual' | 'anual'
  charge_day: number
  charge_month: number | null
  currency: FinanceCurrency
  amount: number
  account_id: string | null
  is_active: boolean
  notes: string | null
  created_at: string
  updated_at: string
  account_name?: string
}

// ─── Statement documents (PRP 02) ───────────────────────────────────────────

export type FinanceDocumentStatus = 'uploaded' | 'processing' | 'processed' | 'error'
export type FinanceDocumentType = 'estado_cuenta' | 'inversion' | 'credito' | 'otro'

/**
 * Where a document is in the ingestion pipeline. DERIVED server-side from data
 * the pipeline already writes (no stage column, no event bus) — see
 * `deriveStage` in the API route.
 *
 * The memory-write step (PRP 04) is deliberately absent: it happens outside
 * this table and isn't observable here, and rendering a step we can't track
 * would be worse than omitting it.
 */
export type FinanceDocumentStage =
  | 'queued'
  | 'rendering'
  | 'extracting'
  | 'importing'
  | 'done'
  | 'failed'

export interface FinanceDocument {
  id: string
  account_id: string | null
  account_name?: string
  doc_type: FinanceDocumentType
  storage_path: string
  file_name: string
  file_hash: string
  account_last4: string | null
  period_start: string | null
  period_end: string | null
  opening_balance: number | null
  closing_balance: number | null
  currency: FinanceCurrency | null
  extracted: Record<string, unknown> | null
  status: FinanceDocumentStatus
  error: string | null
  uploaded_by: string
  created_at: string
  updated_at: string
  markdown_generated_at: string | null

  // ── Derived, never stored ──
  stage: FinanceDocumentStage
  /** For a failed document: the last stage that COMPLETED, so the UI can say
   *  where it broke rather than a bare "failed". */
  failed_after?: FinanceDocumentStage
  /** Movements currently referencing this document — climbs during import. */
  imported_count: number
  /** Present on detail reads only; the list route never returns markdown. */
  markdown?: string | null
  has_markdown: boolean
}

/**
 * A remembered merchant→category decision (PRP 03). Exists so the same
 * merchant lands in the same category every month: without it the model
 * re-decides per statement and every trend degrades silently.
 *
 * `source: 'user'` rules always win and are never overwritten by an agent rule.
 */
export interface FinanceCategoryRule {
  id: string
  merchant_key: string
  display_name: string | null
  category: string
  source: 'agent' | 'user'
  hit_count: number
  last_applied_at: string | null
  created_at: string
  updated_at: string
}

/** What `import_movements` reports back — honest counts, not a bare "ok". */
export interface FinanceImportResult {
  imported: number
  skipped_duplicates: number
  rules_applied: number
  rules_created: number
  /** Rows REJECTED — not in the ledger. */
  errors: { row: number; description?: string; reason: string }[]
  /** Rows imported, with something the caller should know about. */
  warnings: { row: number; description?: string; note: string }[]
}

export interface CategoryTotal {
  category: string
  total_base: number
  count: number
}

export type FinanceRange = '30d' | '3m' | '6m' | '12m'

/**
 * The views of `/finanzas` (PRP 05; `gastos` added by PRP 23, `inversiones` by
 * PRP 24). The id doubles
 * as the `?view=` param and as the i18n key under `finances.rail.*`, so adding
 * a view is one entry here plus one string per locale.
 */
export const FINANCE_VIEWS = [
  'resumen',
  'gastos',
  'movimientos',
  'documentos',
  'balance',
  'inversiones',
  'cierres',
  'recurrentes',
] as const
export type FinanceViewId = (typeof FINANCE_VIEWS)[number]
export const DEFAULT_FINANCE_VIEW: FinanceViewId = 'resumen'

// Punto de la curva: ingresos y gastos ACUMULADOS al día `date` dentro del rango.
export interface SeriesPoint {
  date: string // YYYY-MM-DD
  income_base: number // acumulado
  expense_base: number // acumulado
}

export interface YearSpending {
  year: number
  spending_base: number
  debt_payments_base: number
  transfers_base: number
  covered_days: number
  period_days: number
  partial: boolean
}

export interface FinanceSummary {
  /** `'30d' | '3m' | '6m' | '12m' | 'year' | 'month' | 'custom'` (PRP 23). */
  range: string
  days: number
  /** The resolved period — kind, clamped window, nominal span, prior window. */
  period: ResolvedPeriod
  /** How much of that period the ledger can actually speak for. */
  coverage: PeriodCoverage
  /** Account ids the aggregates were restricted to; null = every account. */
  account_filter: string[] | null
  /**
   * The other two thirds of the outflow band (PRP 23). Separate fields rather
   * than one `outflows` object on purpose: they are three different kinds of
   * money leaving and summing them double-counts once card statements land.
   */
  debt_payments_range_base: number
  transfers_range_base: number
  /**
   * One entry per calendar year present in the ledger, for the year-over-year
   * comparison. Coverage travels WITH each year rather than being re-derived
   * client-side: a year with 16 days of data must never be drawn as a plain
   * bar beside a complete one, and that rule can't live in two places.
   */
  spending_by_year: YearSpending[]
  /** The currency every `*_base` figure below is computed in. */
  base_currency: BaseCurrency
  fx: FinanceFx
  fx_at: string | null // ISO timestamp del FX usado (null = fallback)
  fx_stale: boolean // true si se cayó al FX de respaldo (no vivo)
  burn_range_base: number
  income_range_base: number
  cashflow_range_base: number
  burn_by_category: CategoryTotal[]
  income_by_source: CategoryTotal[]
  series: SeriesPoint[] // curva diaria acumulada del rango
  monthly_burn_base: number // tasa de burn mensual proyectada del rango
  runway_months: number | null
  runway_low_confidence: boolean // true si el runway se calculó con pocos datos
  recurring_monthly_base: number
  /** Total owed across liability accounts, from the latest close. */
  debt_total_base: number
  /** Per-liability-account balances from the latest close, for the debts view. */
  debts: { account: string; kind: FinanceAccountKind; balance_base: number }[]
  /** Investment-account balances from the latest close, one row per account. */
  investments: { account: string; balance_base: number; subtype: InvestmentSubtype | null }[]
  // ── PRP 07: comparison, commitments, savings rate, payoff ──
  /** Same shape as `burn_by_category`, for the PRECEDING equal-length window. */
  burn_by_category_prev: CategoryTotal[]
  burn_prev_range_base: number
  income_prev_range_base: number
  /** `(income − expense) / income`. NULL when income is zero — never 0%. */
  savings_rate: number | null
  savings_rate_prev: number | null
  /** Recurring charges expanded against FINANCE_TZ "today", up to 90 days out. */
  upcoming_charges: UpcomingChargeDto[]
  committed_30_base: number
  committed_60_base: number
  /** One entry per liability account; `missing` when the statement never said. */
  payoffs: DebtPayoff[]

  /**
   * Latest close, RECOMPUTED in the current base from its raw balances.
   * The UI reads these rather than the stored `*_base` columns: a close
   * written before a base change is still denominated in the old base until
   * `recompute_snapshots` runs, and rendering it with today's symbol would be
   * a correct number labelled with the wrong currency.
   */
  latest_close: {
    date: string
    liquid_base: number | null
    net_worth_base: number | null
    delta_liquid_base: number | null
    liquid_secondary: number | null
    /** null bajo base USD: no hay "otra moneda" que mostrar, todo va en dólares. */
    secondary_currency: BaseCurrency | null
  } | null
}

export interface UpcomingChargeDto {
  date: string
  name: string
  amount: number
  amount_base: number
  currency: string
  account?: string
  category?: string
  source: 'recurring' | 'statement'
}

/**
 * A payoff projection, or an honest statement of what's missing. There is no
 * "estimated" variant on purpose: a projection from a guessed rate looks
 * authoritative and is wrong by years.
 */
export interface DebtPayoff {
  account: string
  balance_base: number
  annual_rate_pct?: number
  payment_base?: number
  months?: number
  payoff_date?: string
  total_interest_base?: number
  /** The payment doesn't cover the interest — at this rate it never amortizes. */
  never?: boolean
  /** Which input the statement didn't supply. */
  missing?: 'rate' | 'payment'
}

export interface FinancesPayload {
  accounts: FinanceAccount[]
  movements: FinanceMovement[]
  snapshots: FinanceSnapshot[]
  recurring: FinanceRecurring[]
  summary: FinanceSummary
}
