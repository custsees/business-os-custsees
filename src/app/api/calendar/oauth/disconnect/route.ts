import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { revokeConnection } from '@/lib/calendar/google-oauth'
import { invalidateConfiguredAccountsCache } from '@/lib/calendar/config'

export const runtime = 'nodejs'

const bodySchema = z.object({ type: z.enum(['personal', 'business']) })

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = await getUserRole(user.id)
  if (role !== 'owner' && role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  await revokeConnection(parsed.data.type)
  invalidateConfiguredAccountsCache()

  return NextResponse.json({ ok: true })
}
