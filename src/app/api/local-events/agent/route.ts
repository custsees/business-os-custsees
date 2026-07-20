import { NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import { createServiceClient } from '@/lib/supabase/service'

// Daemon-facing surface for the local-events-scout agent (query_local_event_sources /
// store_local_events tools — see daemon/src/agent/tools/local-events.ts). Same
// gateway-token auth + action-discriminated POST shape as /api/finanzas and
// /api/openclaw/action.

function fingerprint(sourceUrl: string, title: string, eventDate?: string): string {
  const key = `${sourceUrl}|${title.trim().toLowerCase()}|${eventDate ?? ''}`
  return createHash('sha256').update(key).digest('hex')
}

const eventSchema = z.object({
  sourceUrl: z.string(),
  title: z.string().min(1),
  eventDate: z.string().optional(),
  description: z.string().optional(),
  location: z.string().optional(),
  url: z.string().optional(),
})

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('query_config') }),
  z.object({ action: z.literal('store_events'), events: z.array(eventSchema) }),
])

async function handleQueryConfig(supabase: ReturnType<typeof createServiceClient>) {
  const [{ data: sources, error: sourcesErr }, { data: preferences, error: prefsErr }] = await Promise.all([
    supabase.from('local_event_sources').select('url, label').eq('enabled', true),
    supabase.from('local_event_preferences').select('location, interests, kid_ages, notes').maybeSingle(),
  ])
  if (sourcesErr) return { error: sourcesErr.message }
  if (prefsErr) return { error: prefsErr.message }
  return {
    sources: sources ?? [],
    preferences: {
      location: preferences?.location ?? null,
      interests: preferences?.interests ?? [],
      kidAges: preferences?.kid_ages ?? [],
      notes: preferences?.notes ?? null,
    },
  }
}

async function handleStoreEvents(
  supabase: ReturnType<typeof createServiceClient>,
  events: z.infer<typeof eventSchema>[],
) {
  if (events.length === 0) return { newEvents: [] }

  const withFingerprint = events.map((e) => ({ ...e, fingerprint: fingerprint(e.sourceUrl, e.title, e.eventDate) }))
  const { data: existing, error: existingErr } = await supabase
    .from('local_event_seen')
    .select('fingerprint')
    .in('fingerprint', withFingerprint.map((e) => e.fingerprint))
  if (existingErr) return { error: existingErr.message }

  const existingSet = new Set((existing ?? []).map((r) => r.fingerprint))
  const fresh = withFingerprint.filter((e) => !existingSet.has(e.fingerprint))
  if (fresh.length === 0) return { newEvents: [] }

  const { error: insertErr } = await supabase.from('local_event_seen').insert(
    fresh.map((e) => ({
      fingerprint: e.fingerprint,
      source_url: e.sourceUrl,
      title: e.title,
      event_date: e.eventDate ?? null,
    })),
  )
  if (insertErr) return { error: insertErr.message }

  return {
    newEvents: fresh.map(({ fingerprint: _fp, ...rest }) => rest),
  }
}

export async function POST(request: Request) {
  const expectedToken = process.env.OPENCLAW_GATEWAY_TOKEN
  if (!expectedToken) {
    return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 })
  }
  const token = request.headers.get('authorization')?.replace('Bearer ', '')
  if (token !== expectedToken) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body: unknown = await request.json().catch(() => null)
  const parsed = actionSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid payload', details: parsed.error.format() }, { status: 400 })
  }

  const supabase = createServiceClient()
  const result =
    parsed.data.action === 'query_config'
      ? await handleQueryConfig(supabase)
      : await handleStoreEvents(supabase, parsed.data.events)

  const hasError = 'error' in result
  return NextResponse.json({ ok: !hasError, ...result }, { status: hasError ? 400 : 200 })
}
