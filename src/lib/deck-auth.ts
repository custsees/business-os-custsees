import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { hasRole } from '@/lib/auth-utils'

// Owner/admin gate for the Command Deck — the deck exposes the whole
// installation (every session, cron result, agent config), so it follows the
// same posture as project management (project-auth.ts), not member chat.
export async function requireDeckUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { user: null, error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  if (!(await hasRole(user.id, 'owner', 'admin'))) {
    return { user: null, error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { user, error: null }
}

/**
 * Dual-mode gate for deck endpoints the daemon also calls server-to-server
 * (Recall's Ask mode, PRP-06): the shared bearer (same convention as
 * /api/openclaw/action) OR an owner/admin session cookie (the browser).
 * Bearer checked first — it's a single string compare, cheaper than a
 * Supabase round-trip, and daemon calls never carry a session cookie anyway.
 */
export async function requireDeckAccess(request: NextRequest): Promise<{ ok: true; via: 'bearer' | 'session' } | { ok: false; error: NextResponse }> {
  const authHeader = request.headers.get('authorization')
  const expectedToken = process.env.OPENCLAW_GATEWAY_TOKEN
  if (expectedToken && authHeader === `Bearer ${expectedToken}`) {
    return { ok: true, via: 'bearer' }
  }
  const { error } = await requireDeckUser()
  if (error) return { ok: false, error }
  return { ok: true, via: 'session' }
}
