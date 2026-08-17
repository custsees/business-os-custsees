import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { ensureDefaultFleetSeeded } from '@/lib/agent-fleet-seed'
import { getModuleState } from '@/lib/modules'

// GET /api/openclaw/agents-config — la flota activa (PRP 13), leída por el
// daemon (daemon/src/agent/agents-config.ts's fetchRemoteFleet) al boot y en
// cada refresh periódico/POST-triggered. Bearer OPENCLAW_GATEWAY_TOKEN, mismo
// patrón que /api/openclaw/action y /api/openclaw/event — nunca sesión de
// navegador. Devuelve SOLO agentes activos, ya en camelCase para que
// daemon/src/agent/registry-core.ts los consuma sin transformar nada más.
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  const expectedToken = process.env.OPENCLAW_GATEWAY_TOKEN
  if (!expectedToken) {
    return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 })
  }
  const token = authHeader?.replace('Bearer ', '')
  if (token !== expectedToken) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const allRows = await ensureDefaultFleetSeeded(supabase)
  const rows = allRows.filter((r) => r.is_active)

  // Mode filtering (autonomy-family-mode PRP 06): NULL runs in every mode
  // (the carry-over rule, D7) — filtered here, after the query, rather than
  // with a `.or()` clause, so the predicate reads as plain code instead of
  // a query-string fragment.
  const { mode: autonomyMode } = await getModuleState('autonomy')
  const filtered = rows.filter((row) => row.mode === null || row.mode === autonomyMode)

  // Guard against an empty fleet: a mode filter that accidentally excludes
  // every agent would be a silent, confusing degradation (the daemon falls
  // through to a single synthesized default). A misconfigured mode tag
  // should not take the fleet down — fall back to the unfiltered set and
  // say so loudly.
  const active = filtered.length > 0 || rows.length === 0 ? filtered : rows
  if (filtered.length === 0 && rows.length > 0) {
    console.warn(
      `[agents-config] mode filter ('${autonomyMode}') excluded all ${rows.length} active agent(s) — falling back to the unfiltered fleet`,
    )
  }

  const agents = active.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description ?? undefined,
    persona: row.persona ?? '',
    model: row.model ?? undefined,
    effort: row.effort ?? undefined,
    default: row.is_default,
    isActive: true,
    tools: row.tools ?? undefined,
    skills: row.skills ?? undefined,
    customActionIds: row.custom_action_ids ?? null,
    mcpConnectionIds: row.mcp_connection_ids ?? null,
    mcpToolGrants: row.mcp_tool_grants ?? null,
    visibleToRoles: row.visible_to_roles ?? undefined,
    canDelegateTo: row.can_delegate_to ?? [],
    avatar: row.avatar ?? undefined,
    color: row.color ?? undefined,
  }))

  // autonomyMode rides this same response (autonomy-family-mode PRP 06)
  // rather than a new endpoint or daemon-side Supabase credentials — the
  // daemon already fetches this route on the same boot/refresh/reload cycle
  // the cron scheduler needs the mode for.
  return NextResponse.json({ agents, autonomyMode })
}
