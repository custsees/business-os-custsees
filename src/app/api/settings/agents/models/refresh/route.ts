import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { forwardToDaemon } from '@/lib/daemon-proxy'

// POST /api/settings/agents/models/refresh — "Buscar modelos nuevos" button in
// Capabilities → Agents. Forces the daemon to ignore its 6h discovery cache
// and re-check Anthropic /v1/models right now (PRP 26). Owner/admin only,
// same gate as the rest of /api/settings/agents.
export async function POST() {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return forwardToDaemon('/models/refresh', { method: 'POST' })
}
