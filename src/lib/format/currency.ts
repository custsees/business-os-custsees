import { LOCALE_TAG, type Locale } from '@/i18n/config'

/**
 * Locale-aware currency display.
 *
 * `currency` is REQUIRED on purpose (family-finance epic, PRP 02). It used to
 * default to `'MXN'`, and that default is exactly how MXN spread from a config
 * choice into a hardcoded assumption across the finance UI. Now that the base
 * currency is configurable per installation, an omitted currency has to be a
 * compile error rather than a silently wrong symbol on a real money figure.
 *
 * This only changes how a number is FORMATTED (grouping/decimal separators
 * follow the viewer's locale). It never converts — pass an amount already
 * denominated in `currency`.
 */
export function formatCurrency(
  amount: number,
  locale: Locale,
  currency: string,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(LOCALE_TAG[locale], {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
    ...options,
  }).format(amount)
}
