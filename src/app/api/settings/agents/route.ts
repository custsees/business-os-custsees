import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { forwardToDaemon } from '@/lib/daemon-proxy'

// GET /api/settings/agents — rich agent-fleet detail (tools/skills/persona/
// capabilities) for the Settings Agents tab. Owner/admin only — deliberately
// separate from /api/chat/agents, which stays thin and member-facing.
export async function GET() {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return forwardToDaemon('/agents/config', { method: 'GET' })
}
