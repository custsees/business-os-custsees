import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { createServiceClient } from '@/lib/supabase/service'
import { ensureDefaultFleetSeeded } from '@/lib/agent-fleet-seed'
import { fetchToolAllowlist, invalidDelegateTargets, unknownBlueprints, unknownCustomActions, unknownTools } from '@/lib/agent-fleet-validation'
import { buildCatalog } from '@/features/autonomy/data'

// GET /api/settings/agents — rich agent-fleet detail (tools/skills/persona/
// capabilities) for the Settings Agents tab. Owner/admin only — deliberately
// separate from /api/chat/agents, which stays thin and member-facing.
//
// PRP 13: agent rows now come straight from agent_fleet_config (this app's
// own Supabase project), not proxied through the daemon — Settings stays
// usable even if the daemon is down, and edits are immediate, not dependent
// on a file being deployed. capabilities/models/efforts + each agent's
// resolved effectiveAllowedTools are still asked of the daemon: those are
// runtime/code truths (available tool ids, skill bundles), not stored data.
export async function GET() {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const supabase = createServiceClient()
  const rows = await ensureDefaultFleetSeeded(supabase)

  const configRes = await forwardToDaemon('/agents/config', { method: 'GET' })
  const configData = await configRes.json().catch(() => null) as {
    agents?: { id: string; effectiveAllowedTools: string[] }[]
    capabilities?: { tools: string[]; skills: string[]; agentIds: string[] }
    models?: unknown[]
    efforts?: unknown[]
    discovery?: { ran: boolean; error: string | null; fetchedAt: string | null; newCount: number }
  } | null
  const effectiveById = new Map((configData?.agents ?? []).map((a) => [a.id, a.effectiveAllowedTools] as const))

  const { data: actionRows } = await supabase.from('daemon_custom_actions').select('id, name, provider, is_active, connection_revoked_at')
  const actions = (actionRows ?? []).map((row) => ({ id: row.id as string, name: row.name as string, provider: row.provider as string, active: Boolean(row.is_active) && !row.connection_revoked_at }))
  const agents = (rows ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    description: (row.description as string | null) ?? undefined,
    persona: (row.persona as string | null) ?? '',
    model: (row.model as string | null) ?? '',
    effort: (row.effort as string | null) ?? '',
    category: (row.category as string | null) ?? undefined,
    default: row.is_default as boolean,
    isActive: row.is_active as boolean,
    tools: (row.tools as string[] | null) ?? null,
    skills: (row.skills as string[] | null) ?? null,
    canDelegateTo: (row.can_delegate_to as string[] | null) ?? [],
    visibleToRoles: (row.visible_to_roles as string[] | null) ?? [],
    effectiveAllowedTools: effectiveById.get(row.id as string) ?? [],
    avatar: (row.avatar as string | null) ?? undefined,
    color: (row.color as string | null) ?? undefined,
    // null is meaningful here ("runs in every mode"), so it's preserved
    // rather than coerced to undefined like avatar/color above.
    mode: (row.mode as 'business' | 'family' | null) ?? null,
    blueprintIds: (row.blueprint_ids as string[] | null) ?? null,
    customActionIds: (row.custom_action_ids as string[] | null) ?? null,
    composioConnectionIds: (row.composio_connection_ids as string[] | null) ?? null,
  }))

  // Computed here, not asked of the daemon: the catalog is local JSON this
  // app already owns (agent-blueprint-taxonomy PRP 03). Both modes are sent
  // regardless of any single agent's own `mode` — the client picks which
  // one(s) apply per agent being edited (null mode = union of both), same
  // as unknownBlueprints() validates server-side above.
  const blueprints = {
    business: buildCatalog('business').getBlueprints().map((b) => ({ id: b.id, name: b.name })),
    family: buildCatalog('family').getBlueprints().map((b) => ({ id: b.id, name: b.name })),
  }

  return NextResponse.json({
    agents,
    capabilities: {
      ...(configData?.capabilities ?? { tools: [], skills: [], agentIds: agents.map((a) => a.id) }),
      actions,
      actionCategory: { id: 'connected-actions', tools: actions.filter((action) => action.active).map((action) => action.id) },
      blueprints,
    },
    models: configData?.models ?? [],
    efforts: configData?.efforts ?? [],
    discovery: configData?.discovery ?? { ran: false, error: null, fetchedAt: null, newCount: 0 },
  })
}

const createAgentSchema = z.object({
  id: z.string().min(1).regex(/^[a-z0-9-]+$/, 'usa minúsculas, números y guiones'),
  name: z.string().min(1),
  description: z.string().optional(),
  persona: z.string().optional(),
  model: z.string().min(1),
  effort: z.string().min(1),
  tools: z.array(z.string()).nullable().optional(),
  skills: z.array(z.string()).nullable().optional(),
  canDelegateTo: z.array(z.string()).optional(),
  visibleToRoles: z.array(z.enum(['owner', 'admin', 'member'])).optional(),
  avatar: z.string().max(8).optional(),
  color: z.string().max(32).optional(),
  category: z.string().nullable().optional(),
  /** Autonomy mode this agent belongs to. Omitted/null = every mode — see
   * 20260804010000_agent_fleet_mode.sql's carry-over rule. */
  mode: z.enum(['business', 'family']).nullable().optional(),
  /** Catalog blueprint ids this agent is built from (agent-blueprint-
   * taxonomy PRP 03). Omitted/null = not declared — coverage falls back to
   * suggest-blueprint-coverage.ts's fuzzy match. */
  blueprintIds: z.array(z.string()).nullable().optional(),
  customActionIds: z.array(z.string()).nullable().optional(),
})

// POST /api/settings/agents — create a new agent. Never accepts `default` or
// `isActive`: a new agent can never silently steal default status, and
// always starts active — both are the column defaults (false/true).
export async function POST(request: Request) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  const parsed = createAgentSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join('; ') }, { status: 400 })
  }

  const supabase = createServiceClient()

  const [allowlist, activeRows] = await Promise.all([
    fetchToolAllowlist(),
    supabase.from('agent_fleet_config').select('id').eq('is_active', true),
  ])
  const badTools = unknownTools(parsed.data.tools, allowlist)
  if (badTools.length > 0) {
    return NextResponse.json({ error: `tools desconocidas: ${badTools.join(', ')}` }, { status: 400 })
  }
  const badBlueprints = unknownBlueprints(parsed.data.blueprintIds, parsed.data.mode)
  if (badBlueprints.length > 0) {
    return NextResponse.json({ error: `blueprints desconocidos: ${badBlueprints.join(', ')}` }, { status: 400 })
  }
  const badActions = await unknownCustomActions(parsed.data.customActionIds)
  if (badActions.length > 0) return NextResponse.json({ error: `connected Actions inválidas: ${badActions.join(', ')}` }, { status: 400 })
  const activeIds = new Set((activeRows.data ?? []).map((r) => r.id as string))
  const badDelegates = invalidDelegateTargets(parsed.data.id, parsed.data.canDelegateTo, activeIds)
  if (badDelegates.length > 0) {
    return NextResponse.json({ error: `canDelegateTo inválido: ${badDelegates.join(', ')}` }, { status: 400 })
  }

  const { error } = await supabase.from('agent_fleet_config').insert({
    id: parsed.data.id,
    name: parsed.data.name,
    description: parsed.data.description,
    persona: parsed.data.persona ?? '',
    model: parsed.data.model,
    effort: parsed.data.effort,
    category: parsed.data.category ?? null,
    tools: parsed.data.tools ?? null,
    skills: parsed.data.skills ?? null,
    can_delegate_to: parsed.data.canDelegateTo ?? [],
    visible_to_roles: parsed.data.visibleToRoles ?? ['owner', 'admin'],
    avatar: parsed.data.avatar,
    color: parsed.data.color,
    mode: parsed.data.mode ?? null,
    blueprint_ids: parsed.data.blueprintIds ?? null,
    custom_action_ids: parsed.data.customActionIds ?? null,
  })
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  // Best-effort: the periodic refresh (AGENTS_CONFIG_REFRESH_MS) is the
  // safety net if this signal doesn't land.
  const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
  return NextResponse.json({ ok: true, reloadPending: !reload?.ok }, { status: reload?.ok ? 200 : 207 })
}
