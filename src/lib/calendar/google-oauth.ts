import { google, calendar_v3 } from 'googleapis'
import { createServiceClient } from '@/lib/supabase/service'
import type { CalendarAccountType } from '@/features/calendar/types'

const SCOPES = ['https://www.googleapis.com/auth/calendar']

interface StoredConnection {
  account_email: string
  refresh_token: string
  access_token: string | null
  access_token_expires_at: string | null
}

export function oauthRedirectUri(): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/$/, '')
  if (!base) throw new Error('NEXT_PUBLIC_SITE_URL is not configured')
  return `${base}/api/calendar/oauth/callback`
}

export function createOAuthClient() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    throw new Error('Google Calendar OAuth is not configured: set GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET')
  }
  return new google.auth.OAuth2(clientId, clientSecret, oauthRedirectUri())
}

export function buildAuthUrl(state: string): string {
  return createOAuthClient().generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent', // forces a refresh_token every time, even on re-consent
    scope: SCOPES,
    state,
  })
}

export async function exchangeCodeForTokens(code: string) {
  const { tokens } = await createOAuthClient().getToken(code)
  return tokens
}

export async function fetchGoogleAccountEmail(accessToken: string): Promise<string> {
  const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) throw new Error('Failed to fetch Google account email')
  const data = (await res.json()) as { email?: string }
  if (!data.email) throw new Error('Google account email missing from userinfo response')
  return data.email
}

export async function upsertConnection(input: {
  accountType: CalendarAccountType
  accountEmail: string
  refreshToken: string
  accessToken: string | null
  accessTokenExpiresAt: string | null
  scope: string | null
  connectedByProfileId: string | null
}): Promise<void> {
  const service = createServiceClient()
  const { error } = await service.from('calendar_oauth_connections').upsert(
    {
      account_type: input.accountType,
      account_email: input.accountEmail,
      refresh_token: input.refreshToken,
      access_token: input.accessToken,
      access_token_expires_at: input.accessTokenExpiresAt,
      scope: input.scope,
      connected_by_profile_id: input.connectedByProfileId,
    },
    { onConflict: 'account_type' },
  )
  if (error) throw new Error(`Failed to store Google Calendar connection: ${error.message}`)
}

export async function revokeConnection(accountType: CalendarAccountType): Promise<void> {
  const service = createServiceClient()
  const { data } = await service
    .from('calendar_oauth_connections')
    .select('refresh_token')
    .eq('account_type', accountType)
    .maybeSingle()

  if (data?.refresh_token) {
    try {
      await createOAuthClient().revokeToken(data.refresh_token as string)
    } catch {
      // Best effort — proceed to delete the row even if Google's revoke call fails.
    }
  }
  await service.from('calendar_oauth_connections').delete().eq('account_type', accountType)
}

async function getStoredConnection(accountEmail: string): Promise<StoredConnection | null> {
  const service = createServiceClient()
  const { data } = await service
    .from('calendar_oauth_connections')
    .select('account_email, refresh_token, access_token, access_token_expires_at')
    .eq('account_email', accountEmail)
    .maybeSingle()
  return (data as StoredConnection | null) ?? null
}

async function persistRefreshedAccessToken(accountEmail: string, accessToken: string, expiryMs: number | null): Promise<void> {
  try {
    const service = createServiceClient()
    await service
      .from('calendar_oauth_connections')
      .update({
        access_token: accessToken,
        access_token_expires_at: expiryMs ? new Date(expiryMs).toISOString() : null,
      })
      .eq('account_email', accountEmail)
  } catch {
    // Best effort — the next call will just refresh again.
  }
}

/**
 * Authenticated Calendar client for a connected account. Throws a specific,
 * actionable error (reconnect in Settings) if the account isn't connected —
 * this replaces gog's opaque "gog bridge failed" CLI-stderr passthrough.
 */
export async function getGoogleCalendarClient(accountEmail: string): Promise<calendar_v3.Calendar> {
  const connection = await getStoredConnection(accountEmail)
  if (!connection) {
    throw new Error(`Google Calendar account not connected: ${accountEmail}. Reconnect it in Settings.`)
  }

  const client = createOAuthClient()
  client.setCredentials({
    refresh_token: connection.refresh_token,
    access_token: connection.access_token ?? undefined,
    expiry_date: connection.access_token_expires_at ? new Date(connection.access_token_expires_at).getTime() : undefined,
  })
  client.on('tokens', (tokens) => {
    if (tokens.access_token) void persistRefreshedAccessToken(accountEmail, tokens.access_token, tokens.expiry_date ?? null)
  })

  return google.calendar({ version: 'v3', auth: client })
}
