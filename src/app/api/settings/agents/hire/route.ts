import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { createServiceClient } from '@/lib/supabase/service'
import { buildCatalog } from '@/features/autonomy/data'
import { slugifyBlueprintId, dedupeAgentId } from '@/features/agents-admin/lib/hire'
import { DEFAULT_LOCALE } from '@/i18n/config'

// POST /api/settings/agents/hire — agent-blueprint-hiring-flow PRP 01.
// Scaffolds a draft `agent_fleet_config` row from a catalog blueprint:
// id generated (not caller-supplied, unlike the general create route —
// NewAgentForm.tsx's free-text id field has no server-side slug generator to
// reuse), persona seeded from the blueprint's own description, is_active
// false. A separate route rather than a flag on POST /api/settings/agents:
// that route's schema requires id/model/effort up front, which a hire call
// has none of — model/effort are left genuinely null here (falls back to
// AGENT_MODEL/AGENT_EFFORT, see the column comments in
// 20260721000000_agent_fleet_config.sql) and set for real on PRP 02's review
// screen before Activate.
export async function POST(request: Request) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  const parsed = z
    .object({
      blueprintId: z.string().min(1),
      mode: z.enum(['business', 'family']),
    })
    .safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join('; ') }, { status: 400 })
  }

  const blueprint = buildCatalog(parsed.data.mode).getBlueprint(parsed.data.blueprintId, DEFAULT_LOCALE)
  if (!blueprint) {
    return NextResponse.json({ error: 'blueprint no encontrado' }, { status: 404 })
  }

  const supabase = createServiceClient()
  const { data: existingRows, error: fetchError } = await supabase.from('agent_fleet_config').select('id')
  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 })
  }
  const existingIds = new Set((existingRows ?? []).map((r) => r.id as string))
  const id = dedupeAgentId(slugifyBlueprintId(blueprint.id), existingIds)

  const { error: insertError } = await supabase.from('agent_fleet_config').insert({
    id,
    name: blueprint.name,
    persona: blueprint.description,
    model: null,
    effort: null,
    tools: null,
    skills: null,
    can_delegate_to: [],
    visible_to_roles: ['owner', 'admin'],
    mode: parsed.data.mode,
    blueprint_ids: [blueprint.id],
    is_active: false,
  })
  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 400 })
  }

  // Best-effort, same as the general create route — the periodic refresh is
  // the safety net if this signal doesn't land. A draft (is_active: false)
  // doesn't change what the daemon serves anyway, so a dropped signal here
  // is even lower-stakes than on the general route.
  await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => {})

  return NextResponse.json({ id })
}
