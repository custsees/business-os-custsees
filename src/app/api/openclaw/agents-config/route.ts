import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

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
  const { data, error } = await supabase
    .from('agent_fleet_config')
    .select('id, name, description, persona, model, effort, is_default, tools, skills, can_delegate_to, avatar, color')
    .eq('is_active', true)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const agents = (data ?? []).map((row) => ({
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
    canDelegateTo: row.can_delegate_to ?? [],
    avatar: row.avatar ?? undefined,
    color: row.color ?? undefined,
  }))

  return NextResponse.json({ agents })
}
