import type { BaseCurrency } from '@/lib/modules'
import type { FinanceFx } from '../types/finances'

/**
 * FX in base-relative form (family-finance epic, PRP 02).
 *
 * Before this, FX was MXN-shaped ({usd_mxn, eur_mxn, eur_usd}) and the base
 * was hardcoded. Rates are now keyed by currency against whatever base the
 * installation runs, and the base's own rate is always 1.
 *
 * Pre-PRP-02 snapshot rows still hold the old shape on disk. `normalizeFx`
 * reads them rather than rewriting history's rate records — a stored rate is
 * a record of what the rate WAS on that date, and rewriting it would destroy
 * the only thing that makes historical re-denomination correct.
 */

export const SUPPORTED_CURRENCIES = ['MXN', 'USD', 'EUR'] as const

/** Last-resort rates, only used when live FX fails AND there's no prior snapshot. */
const FALLBACK_USD_RATES: Record<string, number> = { USD: 1, MXN: 17.47, EUR: 0.92 }

/** Rates keyed against USD (how many USD one unit of the currency is worth). */
function toUsdRates(fx: FinanceFx): Record<string, number> | null {
  // Modern shape: rates are against `fx.base`; convert them to USD-relative.
  if (fx.base && fx.rates && typeof fx.rates.USD === 'number' && fx.rates.USD > 0) {
    const perUsd = fx.rates.USD // base units per 1 USD
    const out: Record<string, number> = {}
    for (const [cur, perUnit] of Object.entries(fx.rates)) {
      if (typeof perUnit === 'number' && perUnit > 0) out[cur] = perUnit / perUsd
    }
    return out
  }
  // Legacy MXN shape: usd_mxn = MXN per 1 USD, eur_mxn = MXN per 1 EUR.
  if (typeof fx.usd_mxn === 'number' && fx.usd_mxn > 0) {
    const eurMxn = typeof fx.eur_mxn === 'number' && fx.eur_mxn > 0 ? fx.eur_mxn : fx.usd_mxn
    return { USD: 1, MXN: 1 / fx.usd_mxn, EUR: eurMxn / fx.usd_mxn }
  }
  return null
}

/**
 * Re-express any stored FX object (modern or legacy) against `base`.
 * `rates[c]` = base units per 1 unit of `c`; `rates[base]` is always 1.
 */
export function normalizeFx(fx: FinanceFx | null | undefined, base: BaseCurrency): FinanceFx {
  const usdRates = (fx && toUsdRates(fx)) ?? { USD: 1, MXN: 1 / FALLBACK_USD_RATES.MXN, EUR: 1 / FALLBACK_USD_RATES.EUR }
  const baseInUsd = usdRates[base]
  if (!baseInUsd || baseInUsd <= 0) {
    // Base we have no rate for: degrade to an identity table rather than
    // producing silently-wrong numbers.
    return { base, rates: Object.fromEntries(SUPPORTED_CURRENCIES.map((c) => [c, 1])) }
  }
  const rates: Record<string, number> = {}
  for (const cur of SUPPORTED_CURRENCIES) {
    const curInUsd = usdRates[cur]
    // base units per 1 `cur` = (cur in USD) / (base in USD)
    rates[cur] = curInUsd && curInUsd > 0 ? Number((curInUsd / baseInUsd).toFixed(6)) : 1
  }
  rates[base] = 1
  return { base, rates }
}

/** Build a base-relative FX object from USD-keyed rates (the live API's shape). */
export function fxFromUsdRates(usdPerUnit: Record<string, number>, base: BaseCurrency): FinanceFx {
  return normalizeFx({ base: 'USD', rates: usdPerUnit }, base)
}

export function fallbackFx(base: BaseCurrency): FinanceFx {
  // FALLBACK_USD_RATES is "units per 1 USD"; invert to "USD per 1 unit".
  const usdPerUnit = Object.fromEntries(
    Object.entries(FALLBACK_USD_RATES).map(([cur, perUsd]) => [cur, 1 / perUsd]),
  )
  return normalizeFx({ base: 'USD', rates: usdPerUnit }, base)
}

/**
 * Convert an amount into the base currency.
 * Replaces the old `toMxn()` — same role, no hardcoded target.
 */
export function toBase(amount: number, currency: string, fx: FinanceFx): number {
  if (currency === fx.base) return amount
  const rate = fx.rates?.[currency]
  return typeof rate === 'number' && rate > 0 ? amount * rate : amount
}

/**
 * The "other currency" shown alongside the base — or `null` when there isn't
 * a meaningful one.
 *
 * A non-USD base gets USD as its reference: that's the currency the rest of
 * the world quotes against, so "how much is that really" has one answer. A USD
 * base gets `null` instead of the old hardcoded `'MXN'`, which was arbitrary
 * (why MXN and not EUR?) and put a second, non-dollar figure under every
 * dollar KPI. Callers must handle `null` by showing the base figure alone.
 */
export function secondaryCurrencyFor(base: BaseCurrency): BaseCurrency | null {
  return base === 'USD' ? null : 'USD'
}

/** Convert a base-denominated amount into the secondary display currency. */
export function fromBase(amountInBase: number, target: string, fx: FinanceFx): number {
  if (target === fx.base) return amountInBase
  const rate = fx.rates?.[target]
  return typeof rate === 'number' && rate > 0 ? amountInBase / rate : amountInBase
}
