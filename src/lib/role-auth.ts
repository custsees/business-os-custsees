import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'

// Shared owner/admin gate for API routes that should only be reachable by an
// owner or admin (cron management, local-events config, ...). createClient()
// already resolves desktop-app requests to the synthetic owner user
// (src/lib/supabase/server.ts), so this works unchanged on web and desktop.
export async function isOwnerOrAdmin(): Promise<boolean> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  const role = await getUserRole(user.id)
  return role === 'owner' || role === 'admin'
}

// Owner-only gate, for settings that reshape the whole installation rather
// than one surface's contents (module enable/disable, base currency). Admins
// operate the business; only the owner decides what the business *is*.
export async function isOwnerSession(): Promise<boolean> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  return (await getUserRole(user.id)) === 'owner'
}

// Any signed-in user, whatever their role — for reads every role needs (e.g.
// which modules exist, so the sidebar can hide what this installation doesn't run).
export async function hasSession(): Promise<boolean> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return !!user
}
