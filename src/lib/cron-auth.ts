import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'

// Shared owner/admin gate for every /api/cron/* route (list, run/pause/resume,
// edit/create/delete, history). `createClient()` already resolves desktop-app
// requests to the synthetic owner user (src/lib/supabase/server.ts), so this
// works unchanged on web and desktop — no separate bypass needed here.
export async function isCronOwnerOrAdmin(): Promise<boolean> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  const role = await getUserRole(user.id)
  return role === 'owner' || role === 'admin'
}
