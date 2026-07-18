import { LOCALE_TAG, type Locale } from '@/i18n/config'

/**
 * Locale-aware currency display. The underlying aggregates stay MXN-based
 * (docs/FINANCES.md) — this only changes how the number is *formatted*
 * (grouping/decimal separators), not what currency the math is done in.
 */
export function formatCurrency(
  amount: number,
  locale: Locale,
  currency = 'MXN',
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(LOCALE_TAG[locale], {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
    ...options,
  }).format(amount)
}
