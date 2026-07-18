import { cookies, headers } from 'next/headers'
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from './config'

/**
 * Precedence: profiles.locale (mirrored into the cookie at login/signup/switch,
 * see src/actions/auth.ts) → Accept-Language → DEFAULT_LOCALE. Reading the
 * cookie here (instead of querying profiles on every request) avoids a
 * per-request Supabase round trip while keeping the DB row authoritative.
 */
export async function getLocale(): Promise<Locale> {
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value
  if (isLocale(cookieLocale)) return cookieLocale

  const acceptLanguage = (await headers()).get('accept-language')
  const preferred = acceptLanguage?.split(',')[0]?.split('-')[0]?.trim()
  if (isLocale(preferred)) return preferred

  return DEFAULT_LOCALE
}
