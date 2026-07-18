import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale } from '@/i18n/config'

// Unificado 2 jul 2026: existian src/middleware.ts y proxy.ts (root) haciendo lo mismo
// con matchers divergentes. Next 16 + src/: el canonico es src/proxy.ts. Matcher = el
// completo (excluye sw.js/manifest para no romper el service worker de la PWA).
export async function proxy(request: NextRequest) {
  const response = await updateSession(request)
  return withLocaleCookie(request, response)
}

// First-visit-only locale bootstrap (i18n PRP-01): if NEXT_LOCALE isn't set yet,
// derive it from Accept-Language and stamp it on whatever response updateSession
// produced (redirect, 401, or passthrough) — never overwrites an existing value.
// Once a user logs in/signs up/flips the language switcher, src/actions/auth.ts
// keeps this cookie in sync with the authoritative profiles.locale column.
function withLocaleCookie(request: NextRequest, response: NextResponse): NextResponse {
  const existing = request.cookies.get(LOCALE_COOKIE)?.value
  if (isLocale(existing)) return response

  const acceptLanguage = request.headers.get('accept-language')
  const preferred = acceptLanguage?.split(',')[0]?.split('-')[0]?.trim()
  const locale = isLocale(preferred) ? preferred : DEFAULT_LOCALE
  response.cookies.set(LOCALE_COOKIE, locale, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|sw.js|manifest.json|manifest.webmanifest|fonts|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2)$).*)',
  ],
}
