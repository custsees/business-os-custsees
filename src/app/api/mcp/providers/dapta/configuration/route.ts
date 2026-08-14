import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { createServiceClient } from '@/lib/supabase/service'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { activateConnection, clearConfigurationReviewRequired, getSafeConnection } from '@/lib/mcp-connections/repository'
import type { ToolPolicy } from '@/lib/mcp-connections/types'
import { getDaptaConnectionForConfiguration } from '@/lib/mcp-connections/providers/dapta/repository'
import { listLiveDaptaTools } from '@/lib/mcp-connections/providers/dapta/discovery'
import { normalizeDaptaSelection } from '@/lib/mcp-connections/providers/dapta/packs'

export const runtime = 'nodejs'

const bodySchema = z.object({
  allowedTools: z.array(z.string().min(1)).max(200),
  agentIds: z.array(z.string().min(1)).max(200),
  definitionVersion: z.number().int().positive(),
  writeAcknowledged: z.boolean().default(false),
  directEffectAcknowledged: z.boolean().default(false),
  sensitiveReadAcknowledged: z.boolean().default(false),
  memberExposureAcknowledged: z.boolean().default(false),
})

async function requireOwnerOrAdmin(): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  const role = await getUserRole(user.id)
  if (role !== 'owner' && role !== 'admin') {
    return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { ok: true }
}

const CLIENT_ERROR_CODES = new Set([
  'unknown_tool', 'restricted_tool', 'write_ack_required', 'direct_effect_ack_required',
  'sensitive_read_ack_required', 'no_effective_grant', 'member_exposure_ack_required', 'invalid_request',
  'unpolicied_tool', 'invalid_policy', 'restricted_tool_not_allowed',
])

// PUT /api/mcp/providers/dapta/configuration — the Dapta configuration
// modal's save (dapta-mcp-integration PRP 03). Deliberately at
// providers/dapta/configuration rather than the PRP's originally sketched
// connections/dapta/configuration path — kept next to this PRP's sibling
// providers/dapta/connection routes from PRP 02 rather than introducing a
// second top-level Dapta route family for one endpoint.
//
// Unlike Composio's save (src/app/api/composio/connections/[slug]/actions),
// there is no provider-side session to mint or update: Dapta's endpoint and
// header envelope were already validated and encrypted at connect/rotate
// time (PRP 02) and are reused as-is (this PRP's own "Configuration API"
// step 9).
export async function PUT(request: NextRequest) {
  const auth = await requireOwnerOrAdmin()
  if (!auth.ok) return auth.response

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  }
  const {
    allowedTools, agentIds, definitionVersion,
    writeAcknowledged, directEffectAcknowledged, sensitiveReadAcknowledged, memberExposureAcknowledged,
  } = parsed.data

  try {
    const supabase = createServiceClient()
    const forConfig = await getDaptaConnectionForConfiguration(supabase)
    if (!forConfig) {
      return NextResponse.json({ error: 'connection_not_found' }, { status: 404 })
    }
    if (forConfig.state !== 'connected') {
      return NextResponse.json({ error: 'connection_not_ready' }, { status: 409 })
    }
    if (forConfig.definitionVersion !== definitionVersion) {
      return NextResponse.json({ error: 'definition_conflict' }, { status: 409 })
    }

    // 1-2. Re-validate every requested tool against the LIVE server and
    // rebuild the complete policy map from the code-owned manifest — never
    // trust the client's idea of what a tool is named or how risky it is.
    const liveTools = await listLiveDaptaTools(forConfig.apiKey)
    const livePolicyByName = new Map(liveTools.map((tool) => [tool.name, tool.policy]))

    if (allowedTools.some((tool) => !livePolicyByName.has(tool))) {
      return NextResponse.json({ error: 'unknown_tool' }, { status: 400 })
    }
    if (allowedTools.some((tool) => livePolicyByName.get(tool) === 'restricted')) {
      return NextResponse.json({ error: 'restricted_tool' }, { status: 400 })
    }

    // 3-4. Close the selection server-side: guidance whenever anything else
    // is selected, every commit paired with its preview.
    const normalizedTools = normalizeDaptaSelection(allowedTools)
    const toolPolicyMap: Record<string, ToolPolicy> = {}
    for (const tool of normalizedTools) {
      toolPolicyMap[tool] = livePolicyByName.get(tool) ?? 'restricted'
    }

    // 5-7. Acknowledgement gates, computed from the server-recomputed policy
    // map, not the client's claims about which tools are risky.
    const policies = new Set(Object.values(toolPolicyMap))
    const anyWrite = policies.has('preview') || policies.has('commit')
    const anyDirectEffect = policies.has('direct_effect')
    const anySensitiveRead = policies.has('sensitive_read')
    if (anyWrite && !writeAcknowledged) {
      return NextResponse.json({ error: 'write_ack_required' }, { status: 400 })
    }
    if (anyDirectEffect && !directEffectAcknowledged) {
      return NextResponse.json({ error: 'direct_effect_ack_required' }, { status: 400 })
    }
    if (anySensitiveRead && !sensitiveReadAcknowledged) {
      return NextResponse.json({ error: 'sensitive_read_ack_required' }, { status: 400 })
    }

    // 9-10. Reuse the already-validated, already-encrypted endpoint/header
    // envelope from connect/rotate time; grant write + activation flip in
    // one security-definer transaction (PRP 01's activate_mcp_connection).
    // Dapta has no per-connection session concept — sessionId is always ''.
    await activateConnection(supabase, {
      slug: 'dapta',
      definitionVersion,
      allowedTools: normalizedTools,
      toolPolicyMap,
      sessionId: '',
      mcpUrlEnvelope: forConfig.mcpUrlEnvelope,
      mcpHeadersEnvelope: forConfig.mcpHeadersEnvelope,
      agentIds,
      memberExposureAcknowledged,
    })

    // A fresh, successful save against a live-recomputed policy map (steps
    // 1-4 above) is exactly the "owner/admin reviews and re-saves" PRP 05's
    // drift rules require to clear a pending review flag — no separate ack
    // action needed.
    await clearConfigurationReviewRequired(supabase, 'dapta')

    // 11. Best-effort daemon reload — AGENTS_CONFIG_REFRESH_MS is the safety
    // net if the daemon happens to be unreachable right now.
    await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)

    const connection = await getSafeConnection(supabase, 'dapta')
    return NextResponse.json({ ok: true, connection })
  } catch (err) {
    const code = err instanceof Error ? err.message : 'activation_failed'
    const status = code === 'connection_not_found' ? 404
      : code === 'connection_not_ready' || code === 'definition_conflict' ? 409
      : CLIENT_ERROR_CODES.has(code) ? 400
      : 502
    return NextResponse.json({ error: code }, { status })
  }
}
