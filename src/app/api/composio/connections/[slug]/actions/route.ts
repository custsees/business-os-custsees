import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { isCuratedToolkit } from '@/lib/composio/curated'
import { listToolkitTools, ToolkitNotCuratedError } from '@/lib/composio/catalog'
import { isMutating } from '@/lib/composio/mutating'
import { encryptConnectionSecret } from '@/lib/custom-actions/crypto'
import { createConnectionSession, updateConnectionSession } from '@/lib/composio/sessions'
import { activateConnection, getComposioInstallationUserId, getConnectionForActivation, getSafeConnection } from '@/lib/mcp-connections/repository'
import type { ToolPolicy } from '@/lib/mcp-connections/types'

export const runtime = 'nodejs'

const bodySchema = z.object({
  allowedTools: z.array(z.string().min(1)).max(500),
  agentIds: z.array(z.string().min(1)).max(200),
  mutatingAcknowledged: z.boolean().default(false),
  memberExposureAcknowledged: z.boolean().default(false),
  definitionVersion: z.number().int().positive(),
})

interface Params {
  params: Promise<{ slug: string }>
}

const CLIENT_ERROR_CODES = new Set(['unknown_tool', 'mutating_ack_required', 'no_effective_grant', 'member_exposure_ack_required', 'invalid_request'])

// PUT /api/composio/connections/[slug]/actions — the action-selection
// modal's save. Mints (or updates) the per-connection Composio session,
// encrypts its MCP endpoint (url + headers), and activates atomically
// (PRP 04).
//
// Ground-truth gap found while implementing: the PRP's own body-shape line
// only names allowedTools/agentIds/mutatingAcknowledged, but its numbered
// server-side steps and verification plan both require definitionVersion
// (optimistic concurrency, definition_conflict) and
// memberExposureAcknowledged (mirroring activate_daemon_custom_action's
// member_exposure_ack_required verbatim, per this same PRP's own ground
// truth) — added to the body here to make the documented behavior reachable.
export async function PUT(request: NextRequest, { params }: Params) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { slug } = await params
  if (!isCuratedToolkit(slug)) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  }
  const { allowedTools, agentIds, mutatingAcknowledged, memberExposureAcknowledged, definitionVersion } = parsed.data

  try {
    const supabase = createServiceClient()
    const connection = await getConnectionForActivation(supabase, slug)
    if (!connection) {
      return NextResponse.json({ error: 'connection_not_found' }, { status: 404 })
    }
    if (connection.state !== 'connected') {
      return NextResponse.json({ error: 'connection_not_ready' }, { status: 409 })
    }

    // 1. Re-validate every allowedTools entry against the LIVE toolkit tool
    // list — never trust the client's idea of what a tool is named.
    let liveTools
    try {
      liveTools = await listToolkitTools(slug)
    } catch (err) {
      if (err instanceof ToolkitNotCuratedError) {
        return NextResponse.json({ error: 'not_found' }, { status: 404 })
      }
      throw err
    }
    const liveSlugs = new Set(liveTools.map((tool) => tool.slug))
    if (allowedTools.some((tool) => !liveSlugs.has(tool))) {
      return NextResponse.json({ error: 'unknown_tool' }, { status: 400 })
    }

    // 2. Recompute isMutating server-side — this classification decides
    // PRP 05's confirmation gate, so it is never taken from the client.
    // Translated into the generic six-state vocabulary (dapta-mcp-integration
    // PRP 01, decision 9) losslessly: Composio's actions are always either
    // reads or direct writes, so false -> safe_read / true -> direct_effect
    // carries exactly the same information the boolean did.
    const toolPolicyMap: Record<string, ToolPolicy> = {}
    let anyMutating = false
    for (const tool of allowedTools) {
      const mutating = isMutating(tool)
      toolPolicyMap[tool] = mutating ? 'direct_effect' : 'safe_read'
      if (mutating) anyMutating = true
    }
    if (anyMutating && !mutatingAcknowledged) {
      return NextResponse.json({ error: 'mutating_ack_required' }, { status: 400 })
    }

    // 3-4. First activation mints a session; every later save updates the
    // same one in place (session.mcp.url/.headers stay valid across an
    // update — see src/lib/composio/sessions.ts's own ground-truth note).
    const installationUserId = await getComposioInstallationUserId(supabase)
    const minted = connection.sessionId
      ? await updateConnectionSession({ sessionId: connection.sessionId, toolkitSlug: slug, allowedTools })
      : await createConnectionSession({
          userId: installationUserId,
          toolkitSlug: slug,
          authConfigId: connection.authConfigId ?? '',
          connectedAccountId: connection.connectedAccountId ?? '',
          allowedTools,
        })

    // 5. Encrypt both the URL and the headers object — both are exactly as
    // bearer-grade as each other.
    const key = process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY
    const mcpUrlEnvelope = encryptConnectionSecret(minted.mcpUrl, key)
    const mcpHeadersEnvelope = encryptConnectionSecret(JSON.stringify(minted.mcpHeaders), key)

    // 6-7. Grant write + activation flip in one security-definer transaction.
    await activateConnection(supabase, {
      slug,
      definitionVersion,
      allowedTools,
      toolPolicyMap,
      sessionId: minted.sessionId,
      mcpUrlEnvelope,
      mcpHeadersEnvelope,
      agentIds,
      memberExposureAcknowledged,
    })

    // 8. Best-effort daemon reload — AGENTS_CONFIG_REFRESH_MS is the safety
    // net if the daemon happens to be unreachable right now. No daemon
    // restart either way.
    await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)

    const safeConnection = await getSafeConnection(supabase, slug)
    return NextResponse.json({ ok: true, connection: safeConnection })
  } catch (err) {
    const code = err instanceof Error ? err.message : 'activation_failed'
    const status = code === 'connection_not_found' ? 404
      : code === 'connection_not_ready' || code === 'definition_conflict' ? 409
      : CLIENT_ERROR_CODES.has(code) ? 400
      : 502
    return NextResponse.json({ error: code }, { status })
  }
}
