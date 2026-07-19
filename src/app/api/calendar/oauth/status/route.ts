import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { createServiceClient } from '@/lib/supabase/service'
import type { CalendarAccountType } from '@/features/calendar/types'

export const runtime = 'nodejs'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = await getUserRole(user.id)
  if (role !== 'owner' && role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const service = createServiceClient()
  const { data } = await service
    .from('calendar_oauth_connections')
    .select('account_type, account_email')

  const rows = (data ?? []) as { account_type: CalendarAccountType; account_email: string }[]
  const byType = Object.fromEntries(rows.map((row) => [row.account_type, { email: row.account_email }]))

  return NextResponse.json({
    personal: byType.personal ?? null,
    business: byType.business ?? null,
  })
}
