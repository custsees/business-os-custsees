import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import {
  exchangeCodeForTokens,
  fetchGoogleAccountEmail,
  upsertConnection,
} from '@/lib/calendar/google-oauth'
import { invalidateConfiguredAccountsCache } from '@/lib/calendar/config'
import type { CalendarAccountType } from '@/features/calendar/types'

export const runtime = 'nodejs'

const STATE_COOKIE = 'gcal_oauth_state'

function redirectClearingCookie(request: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, request.url))
  response.cookies.delete(STATE_COOKIE)
  return response
}

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/login', request.url))

  const role = await getUserRole(user.id)
  if (role !== 'owner' && role !== 'admin') {
    return redirectClearingCookie(request, '/capabilities?tab=integrations&calendarError=forbidden')
  }

  const url = new URL(request.url)
  if (url.searchParams.get('error')) {
    return redirectClearingCookie(request, '/capabilities?tab=integrations&calendarError=access_denied')
  }

  const stateParam = url.searchParams.get('state')
  const code = url.searchParams.get('code')
  const cookieValue = request.cookies.get(STATE_COOKIE)?.value
  const [cookieState, type] = cookieValue?.split(':') ?? []

  if (!code || !stateParam || !cookieState || stateParam !== cookieState) {
    return redirectClearingCookie(request, '/capabilities?tab=integrations&calendarError=state_mismatch')
  }
  if (type !== 'personal' && type !== 'business') {
    return redirectClearingCookie(request, '/capabilities?tab=integrations&calendarError=invalid_type')
  }

  try {
    const tokens = await exchangeCodeForTokens(code)
    if (!tokens.refresh_token) {
      return redirectClearingCookie(request, '/capabilities?tab=integrations&calendarError=no_refresh_token')
    }

    const accountEmail = await fetchGoogleAccountEmail(tokens.access_token ?? '')

    await upsertConnection({
      accountType: type as CalendarAccountType,
      accountEmail,
      refreshToken: tokens.refresh_token,
      accessToken: tokens.access_token ?? null,
      accessTokenExpiresAt: tokens.expiry_date ? new Date(tokens.expiry_date).toISOString() : null,
      scope: tokens.scope ?? null,
      connectedByProfileId: user.id,
    })
    invalidateConfiguredAccountsCache()

    return redirectClearingCookie(request, `/capabilities?tab=integrations&calendarConnected=${type}`)
  } catch {
    return redirectClearingCookie(request, '/capabilities?tab=integrations&calendarError=generic')
  }
}
