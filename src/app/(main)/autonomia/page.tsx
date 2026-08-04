import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { landingRouteFor } from '@/lib/permissions'
import { getModuleState, isAutonomyMode } from '@/lib/modules'
import { AutonomyPage } from '@/features/autonomy'

export const metadata = { title: 'Autonomía' }

// Server-side module gate (autonomy-map epic, PRP 01) — same shape as
// /finanzas (family-finance epic, PRP 01). The sidebar hiding its entry is
// cosmetic; this is what actually makes the surface absent — including for
// someone with the URL — when the installation doesn't run it. Default is
// OFF (src/lib/modules.ts), so this redirect fires on every installation
// until an owner opts in from Settings.
export default async function AutonomiaRoute() {
  const { enabled, mode } = await getModuleState('autonomy')
  if (!enabled) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    const role = user ? await getUserRole(user.id) : null
    redirect(role ? landingRouteFor(role) : '/chat')
  }

  return <AutonomyPage mode={isAutonomyMode(mode) ? mode : 'business'} />
}
