import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { siteUrl } from '@/lib/site-url'
import { isCuratedToolkit } from '@/lib/composio/curated'
import { resolveAuthConfigId } from '@/lib/composio/auth-configs'
import { beginLink } from '@/lib/composio/connect'
import { upsertPendingConnection, getComposioInstallationUserId } from '@/lib/mcp-connections/repository'
import { generateStateToken, stateTokenExpiresAt } from '@/lib/composio/state-token'

export const runtime = 'nodejs'

const bodySchema = z.object({
  toolkitSlug: z.string().min(1),
  displayName: z.string().min(1).max(120),
})

// POST /api/composio/connections — begins (or restarts) a hosted connect
// attempt. Returns { redirectUrl }; the client sets window.location itself
// rather than this route redirecting server-side, so a popup blocker or a
// slow network shows a spinner, not a dead page (PRP 03).
export async function POST(request: NextRequest) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  }
  const { toolkitSlug, displayName } = parsed.data

  // The curated shortlist is a server-side gate everywhere, not just the
  // catalog reads (epic README decision 11) — a slug outside it 404s before
  // any Composio call, so it can never be connected by guessing at the API.
  if (!isCuratedToolkit(toolkitSlug)) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  try {
    const supabase = createServiceClient()
    const [authConfigId, installationUserId] = await Promise.all([
      resolveAuthConfigId(toolkitSlug),
      getComposioInstallationUserId(supabase),
    ])

    const stateToken = generateStateToken()
    await upsertPendingConnection(supabase, {
      slug: toolkitSlug,
      displayName,
      provider: 'composio',
      providerConnectionKey: toolkitSlug,
      serverName: toolkitSlug,
      authConfigId,
      stateToken,
      stateTokenExpiresAt: stateTokenExpiresAt(),
    })

    const callbackUrl = `${siteUrl()}/api/composio/connections/callback?slug=${encodeURIComponent(toolkitSlug)}&state=${encodeURIComponent(stateToken)}`
    const { redirectUrl } = await beginLink(installationUserId, authConfigId, callbackUrl)

    return NextResponse.json({ redirectUrl })
  } catch {
    return NextResponse.json({ error: 'composio_unavailable' }, { status: 502 })
  }
}
