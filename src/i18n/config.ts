export const LOCALES = ['es', 'en'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'es'
export const LOCALE_COOKIE = 'NEXT_LOCALE'

export function isLocale(value: string | null | undefined): value is Locale {
  return !!value && (LOCALES as readonly string[]).includes(value)
}

/** Full BCP-47 tag per locale, for Intl.* / date-fns formatting (grouping, decimal separator, etc). */
export const LOCALE_TAG: Record<Locale, string> = {
  es: 'es-MX',
  en: 'en-US',
}
