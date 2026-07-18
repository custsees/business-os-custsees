import { formatDistanceToNow } from 'date-fns'
import { es, enUS } from 'date-fns/locale'
import { LOCALE_TAG, type Locale } from '@/i18n/config'

const DATE_FNS_LOCALE = { es, en: enUS } as const

/** Locale-aware date formatting (Intl.DateTimeFormat), bound to the configured TZ by the caller. */
export function formatDate(date: Date | string, locale: Locale, options?: Intl.DateTimeFormatOptions): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], options).format(d)
}

/** "3 days ago" / "hace 3 días" — replaces the ad hoc `import { es } from 'date-fns/locale'` pattern. */
export function formatRelativeTime(date: Date | string, locale: Locale, addSuffix = false): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return formatDistanceToNow(d, { addSuffix, locale: DATE_FNS_LOCALE[locale] })
}
