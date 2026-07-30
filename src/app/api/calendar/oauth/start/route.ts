import { randomBytes } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { buildAuthUrl } from '@/lib/calendar/google-oauth'

export const runtime = 'nodejs'

const STATE_COOKIE = 'gcal_oauth_state'
const typeSchema = z.enum(['personal', 'business'])

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/login', request.url))

  const role = await getUserRole(user.id)
  if (role !== 'owner' && role !== 'admin') {
    return NextResponse.redirect(new URL('/capabilities?tab=integrations&calendarError=forbidden', request.url))
  }

  const parsedType = typeSchema.safeParse(new URL(request.url).searchParams.get('type'))
  if (!parsedType.success) {
    return NextResponse.redirect(new URL('/capabilities?tab=integrations&calendarError=invalid_type', request.url))
  }

  const state = randomBytes(24).toString('base64url')
  const response = NextResponse.redirect(buildAuthUrl(state))
  response.cookies.set(STATE_COOKIE, `${state}:${parsedType.data}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/calendar/oauth',
    maxAge: 600,
  })
  return response
}
