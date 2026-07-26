import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { landingRouteFor } from '@/lib/permissions'
import { getModuleState } from '@/lib/modules'
import { FinancesPage } from '@/features/finances'

export const metadata = { title: 'Finanzas' }

// Server-side module gate (family-finance epic, PRP 01). The sidebar hiding
// its entry is cosmetic; this is what actually makes the surface absent when
// the installation doesn't run finances — including for someone with the URL.
export default async function FinanzasRoute() {
  const { enabled } = await getModuleState('finances')
  if (!enabled) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    const role = user ? await getUserRole(user.id) : null
    redirect(role ? landingRouteFor(role) : '/chat')
  }

  return <FinancesPage />
}
