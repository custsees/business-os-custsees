import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'

const PREFERENCES_ID = '00000000-0000-0000-0000-000000000001'

const putSchema = z.object({
  location: z.string().optional(),
  interests: z.array(z.string()).optional(),
  kidAges: z.array(z.number().int().min(0).max(120)).optional(),
  notes: z.string().optional(),
})

export async function GET() {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('local_event_preferences')
    .select('location, interests, kid_ages, notes')
    .eq('id', PREFERENCES_ID)
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({
    preferences: {
      location: data?.location ?? '',
      interests: data?.interests ?? [],
      kidAges: data?.kid_ages ?? [],
      notes: data?.notes ?? '',
    },
  })
}

export async function PUT(req: NextRequest) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const body: unknown = await req.json().catch(() => null)
  const parsed = putSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid body', details: parsed.error.format() }, { status: 400 })
  }

  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('local_event_preferences')
    .upsert(
      {
        id: PREFERENCES_ID,
        location: parsed.data.location ?? null,
        interests: parsed.data.interests ?? [],
        kid_ages: parsed.data.kidAges ?? [],
        notes: parsed.data.notes ?? null,
      },
      { onConflict: 'id' },
    )
    .select('location, interests, kid_ages, notes')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({
    preferences: {
      location: data.location ?? '',
      interests: data.interests ?? [],
      kidAges: data.kid_ages ?? [],
      notes: data.notes ?? '',
    },
  })
}
