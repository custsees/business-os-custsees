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
