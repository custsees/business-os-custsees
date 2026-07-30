import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { allowedAgentIds, loadFleetAccessInfo } from '@/lib/agent-access'

const CLAUDECLAW_URL = process.env.CLAUDECLAW_URL ?? 'http://localhost:3099'
const CLAUDECLAW_TOKEN = process.env.OPENCLAW_GATEWAY_TOKEN ?? ''

interface DaemonAgent {
  id: string
  name: string
  description?: string
  model: string
  effort: string
  default: boolean
  avatar?: string
  color?: string
}

// GET /api/chat/agents — la lista de agentes que el usuario ACTUAL puede usar
// (proxya GET /agents del daemon, filtrado por rol vía src/lib/agent-access.ts).
// Alimenta el AgentPicker: con 0-1 agentes visibles, la UI lo oculta.
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
  }

  const role = await getUserRole(user.id)
  if (!role) {
    return new Response(JSON.stringify({ error: 'Forbidden: no profile role found' }), { status: 403 })
  }

  try {
    const upstream = await fetch(`${CLAUDECLAW_URL}/agents`, {
      headers: { Authorization: `Bearer ${CLAUDECLAW_TOKEN}` },
      signal: AbortSignal.timeout(15_000),
    })
    if (!upstream.ok) {
      const text = await upstream.text()
      return new Response(text, { status: upstream.status })
    }

    const data = await upstream.json() as { agents?: DaemonAgent[] }
    const fleet = await loadFleetAccessInfo()
    const allowed = allowedAgentIds(role, fleet)
    const agents = allowed === 'all'
      ? (data.agents ?? [])
      : (data.agents ?? []).filter((a) => allowed.includes(a.id))

    return Response.json({ agents })
  } catch {
    return new Response(JSON.stringify({ error: 'ClaudeClaw unreachable' }), { status: 503 })
  }
}
