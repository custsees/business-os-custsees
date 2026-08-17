import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { getAgentEquipment, setAgentEquipment } from '@/lib/mcp-connections/repository'

export const runtime = 'nodejs'

const CLIENT_ERROR_CODES = new Set(['member_exposure_ack_required', 'tool_not_enabled', 'invalid_request'])

function statusForError(code: string): number {
  if (code === 'connection_not_found' || code === 'agent_not_found') return 404
  if (code === 'connection_not_ready' || code === 'definition_conflict') return 409
  if (CLIENT_ERROR_CODES.has(code)) return 400
  return 502
}

// GET /api/settings/agents/:id/equipment — agent-mcp-equipment PRP 02. The
// create/hire equipment picker's read model: every *active* connection, not
// only ones this agent already holds (SafeAgentEquipmentConnection.isGranted
// tells the two apart) — the picker needs the full menu to offer.
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { id } = await params
  const supabase = createServiceClient()
  const equipment = await getAgentEquipment(supabase, id)
  if (!equipment) {
    return NextResponse.json({ error: 'agent_not_found' }, { status: 404 })
  }
  return NextResponse.json(equipment)
}

const connectionInputSchema = z.object({
  slug: z.string().min(1),
  tools: z.array(z.string()).nullable(),
  definitionVersion: z.number().int().positive(),
})
const revokeInputSchema = z.object({
  slug: z.string().min(1),
  definitionVersion: z.number().int().positive(),
})
const bodySchema = z.object({
  connections: z.array(connectionInputSchema).default([]),
  revoke: z.array(revokeInputSchema).default([]),
  memberExposureAcknowledged: z.boolean().default(false),
})

// PUT /api/settings/agents/:id/equipment — save from the picker. `connections`
// grants/re-narrows, `revoke` fully un-equips — both explicit lists, per
// setAgentEquipment's own doc: a connection this agent already holds that is
// simply absent from `connections` is left untouched, never implicitly
// revoked by omission. This is what lets the legacy Dapta route below keep
// calling this same path with only its one connection in the body.
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { id } = await params
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  }
  if (parsed.data.connections.length === 0 && parsed.data.revoke.length === 0) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  }

  try {
    const supabase = createServiceClient()
    const equipment = await setAgentEquipment(supabase, {
      agentId: id,
      connections: parsed.data.connections,
      revoke: parsed.data.revoke,
      memberExposureAcknowledged: parsed.data.memberExposureAcknowledged,
    })

    // Best-effort daemon reload — AGENTS_CONFIG_REFRESH_MS is the safety net
    // if the daemon happens to be unreachable right now, same posture as
    // every other grant-mutating route in this epic family.
    await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)

    return NextResponse.json(equipment)
  } catch (err) {
    const code = err instanceof Error ? err.message : 'equip_failed'
    return NextResponse.json({ error: code }, { status: statusForError(code) })
  }
}
