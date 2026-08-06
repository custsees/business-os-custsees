import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { buildCatalog } from '@/features/autonomy/data'
import { DEFAULT_LOCALE } from '@/i18n/config'

// GET /api/settings/agents/:id/blueprint-context — agent-blueprint-hiring-flow
// PRP 02. The review screen needs blueprint context (department, owned jobs)
// that AgentDetailModal has no reason to show. Computed server-side and kept
// to one agent's single blueprint, same "don't import the ~600KB catalog into
// a client bundle" rule the taxonomy epic's PRP 03 established for the
// Settings blueprint picker — a per-agent endpoint stays small regardless of
// catalog size, unlike threading every blueprint's job list through
// GET /api/settings/agents for all agents at once.
//
// Decision 5 (one blueprint per hire) means a hire draft always has exactly
// one blueprint id; this reads only the first if an agent happens to carry
// more (manually declared via the general multi-select picker).
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { id } = await params
  const supabase = createServiceClient()
  const { data: row, error } = await supabase
    .from('agent_fleet_config')
    .select('mode, blueprint_ids')
    .eq('id', id)
    .maybeSingle()
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  const blueprintIds = (row?.blueprint_ids as string[] | null) ?? []
  if (blueprintIds.length === 0) {
    return NextResponse.json({ blueprint: null, department: null, jobs: [] })
  }
  const blueprintId = blueprintIds[0]
  const mode = (row?.mode as 'business' | 'family' | null) ?? null

  // mode: null means "declared without a mode-scoped agent" — try business
  // then family, same union-search posture as unknownBlueprints().
  const catalogs = mode ? [buildCatalog(mode)] : [buildCatalog('business'), buildCatalog('family')]
  for (const catalog of catalogs) {
    const blueprint = catalog.getBlueprint(blueprintId, DEFAULT_LOCALE)
    if (!blueprint) continue
    const department = catalog.getBlueprintDepartment(blueprintId, DEFAULT_LOCALE)
    const jobs = catalog.getJobsByBlueprint(blueprintId, DEFAULT_LOCALE).map((j) => ({
      id: j.id,
      name: j.name,
      department: j.department,
    }))
    return NextResponse.json({
      blueprint: { id: blueprint.id, name: blueprint.name, description: blueprint.description, requires: blueprint.requires },
      department: department ? { id: department.id, name: department.name, color: department.color } : null,
      jobs,
    })
  }

  return NextResponse.json({ blueprint: null, department: null, jobs: [] })
}
