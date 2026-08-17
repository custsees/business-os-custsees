import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { createServiceClient } from '@/lib/supabase/service'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { setAgentEquipment } from '@/lib/mcp-connections/repository'

export const runtime = 'nodejs'

const bodySchema = z.object({
  agentId: z.string().min(1),
  definitionVersion: z.number().int().positive(),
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

const CLIENT_ERROR_CODES = new Set(['member_exposure_ack_required', 'invalid_request'])

/**
 * POST /api/mcp/providers/dapta/equip — dapta-mcp-integration PRP 06. The
 * Blueprint hire/review flow's "Equip this agent" add-one grant, distinct
 * from PUT .../configuration's full-replace save (PRP 03). Owner/admin only,
 * same gate as every other Dapta mutation route.
 *
 * agent-mcp-equipment PRP 02: a thin delegate to
 * `setAgentEquipment`/`PUT /api/settings/agents/[id]/equipment` rather than
 * a second independently-writable equipment path — `dapta-mcp-integration`
 * PRP 01 set the precedent ("do not keep two writable activation paths")
 * and it applies here too. `tools: null` reproduces this route's own
 * always-full-grant behavior exactly; it never accepted a tool subset, so
 * no caller's behavior changes. PRP 03 deletes this route once
 * `AgentReviewDaptaEquipment.tsx` (its only caller) is replaced by the
 * provider-neutral picker.
 */
export async function POST(request: NextRequest) {
  const auth = await requireOwnerOrAdmin()
  if (!auth.ok) return auth.response

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  }
  const { agentId, definitionVersion, memberExposureAcknowledged } = parsed.data

  try {
    const supabase = createServiceClient()
    const equipment = await setAgentEquipment(supabase, {
      agentId,
      connections: [{ slug: 'dapta', tools: null, definitionVersion }],
      memberExposureAcknowledged,
    })

    // Best-effort daemon reload — AGENTS_CONFIG_REFRESH_MS is the safety net
    // if the daemon happens to be unreachable right now (same posture as
    // every other grant-mutating route in this epic).
    await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)

    return NextResponse.json({ ok: true, equipment })
  } catch (err) {
    const code = err instanceof Error ? err.message : 'equip_failed'
    const status = code === 'connection_not_found' || code === 'agent_not_found' ? 404
      : code === 'connection_not_ready' || code === 'definition_conflict' ? 409
      : CLIENT_ERROR_CODES.has(code) ? 400
      : 502
    return NextResponse.json({ error: code }, { status })
  }
}
