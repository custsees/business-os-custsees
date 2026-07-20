import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { createClient } from '@/lib/supabase/server'

const createSchema = z.object({
  url: z.string().url(),
  label: z.string().optional(),
})

export async function GET() {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('local_event_sources')
    .select('id, url, label, enabled, created_at')
    .order('created_at', { ascending: true })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ sources: data ?? [] })
}

export async function POST(req: NextRequest) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const body: unknown = await req.json().catch(() => null)
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid body', details: parsed.error.format() }, { status: 400 })
  }

  const authed = await createClient()
  const { data: { user } } = await authed.auth.getUser()

  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('local_event_sources')
    .insert({ url: parsed.data.url, label: parsed.data.label ?? null, created_by: user?.id ?? null })
    .select('id, url, label, enabled, created_at')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ source: data }, { status: 201 })
}
