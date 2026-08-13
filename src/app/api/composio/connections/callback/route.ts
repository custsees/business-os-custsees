import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { createServiceClient } from '@/lib/supabase/service'
import { findLatestConnectedAccount } from '@/lib/composio/connect'
import {
  clearConsumedStateToken, findConnectionByStateToken, getComposioInstallationUserId,
  markConnectionConnected, markConnectionFailed,
} from '@/lib/mcp-connections/repository'
import { isStateTokenValid } from '@/lib/composio/state-token'

export const runtime = 'nodejs'

/**
 * GET /api/composio/connections/callback — Composio returns the browser
 * here after the hosted auth page + provider consent screen. Per Composio's
 * own contract (confirmed against the installed SDK's `CreateConnectedAccountLinkOptions`
 * doc comment), the ONLY thing appended to our callbackUrl is
 * `?status=success` or `?status=failed` — never a connected-account id, so
 * a successful callback still needs a separate lookup to learn which
 * account was created.
 *
 * Gated by the state token, not a session check alone — same posture as
 * `calendar/oauth/callback`, which checks the session role as a second,
 * defense-in-depth layer on top of its own state cookie. Never a 500: every
 * failure path redirects with a legible `?appError=` reason.
 */
export async function GET(request: NextRequest) {
  const redirectTo = (path: string) => NextResponse.redirect(new URL(path, request.url))

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return redirectTo('/login')
  const role = await getUserRole(user.id)
  if (role !== 'owner' && role !== 'admin') {
    return redirectTo('/capabilities?tab=mcp&appError=forbidden')
  }

  const url = new URL(request.url)
  const slugParam = url.searchParams.get('slug')
  const stateParam = url.searchParams.get('state')
  const status = url.searchParams.get('status')

  if (!stateParam) {
    return redirectTo('/capabilities?tab=mcp&appError=state_mismatch')
  }

  const service = createServiceClient()

  try {
    const row = await findConnectionByStateToken(service, stateParam)
    if (!row || !isStateTokenValid({ storedToken: row.state_token, storedExpiresAt: row.state_token_expires_at, providedToken: stateParam })) {
      return redirectTo('/capabilities?tab=mcp&appError=state_mismatch')
    }
    const slug = slugParam ?? row.id

    if (status !== 'success') {
      await markConnectionFailed(service, { slug, errorCode: 'access_denied' })
      return redirectTo(`/capabilities?tab=mcp&appError=access_denied&app=${encodeURIComponent(slug)}`)
    }

    const installationUserId = await getComposioInstallationUserId(service)
    const account = await findLatestConnectedAccount(installationUserId, slug)

    if (account?.status === 'ACTIVE') {
      await markConnectionConnected(service, { slug, connectedAccountId: account.id })
    } else {
      // Composio confirmed success, but hasn't finished settling the
      // account on their side yet — a real propagation delay, not an
      // error. Leave state='pending'; the client's bounded poll
      // (GET .../status) picks up the eventual ACTIVE flip.
      await clearConsumedStateToken(service, slug)
    }

    return redirectTo(`/capabilities?tab=mcp&appConnected=${encodeURIComponent(slug)}`)
  } catch {
    return redirectTo('/capabilities?tab=mcp&appError=generic')
  }
}
