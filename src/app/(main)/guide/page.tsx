import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { landingRouteFor } from '@/lib/permissions'
import { getModuleState } from '@/lib/modules'
import { GuideShell } from '@/features/guide'

export const metadata = { title: 'Guide' }

// Server-side module gate (guided-tour epic, PRP 01) — same shape as
// /autonomia and /finanzas. Default is ON (src/lib/modules.ts), unlike
// autonomy: this is a newcomer aid meant to reach an unconfigured install.
export default async function GuideRoute() {
  const { enabled } = await getModuleState('guide')
  if (!enabled) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    const role = user ? await getUserRole(user.id) : null
    redirect(role ? landingRouteFor(role) : '/chat')
  }
  return <GuideShell />
}
