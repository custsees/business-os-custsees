import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { hasRole } from '@/lib/auth-utils'

// Owner/admin gate for project management — same posture as /api/tasks'
// requireTaskUser (members read the board through their own scoped auto-filter;
// creating/editing/closing projects is an owner/admin action).
export async function requireProjectUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { user: null, error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  if (!(await hasRole(user.id, 'owner', 'admin'))) {
    return { user: null, error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { user, error: null }
}
