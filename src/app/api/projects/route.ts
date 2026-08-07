import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createServiceClient } from '@/lib/supabase/service'
import { requireProjectUser } from '@/lib/project-auth'
import { PROJECT_COLOR_HEXES, DEFAULT_PROJECT_COLOR } from '@/features/projects/palette'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createSchema = z.object({
  name: z.string().trim().min(1),
  color: z.enum(PROJECT_COLOR_HEXES as [string, ...string[]]).optional(),
})

// GET /api/projects — all projects (active + closed) plus per-project task
// counts: `open_task_count` (status not in done/archived) and
// `total_task_count` (every task, whatever its status). One extra query, both
// counts accumulated in the same pass.
//
// The totals exist because the open count alone can't tell "never had any
// tasks" apart from "had tasks and finished them" — both read 0. The autonomy
// board's Build-this-job button needs that distinction to decide whether it's
// offering a first build or a re-brief.
export async function GET() {
  const auth = await requireProjectUser()
  if (auth.error) return auth.error

  const service = createServiceClient()
  const [{ data: projects, error }, { data: taskRows }] = await Promise.all([
    service.from('projects').select('*').order('position', { ascending: true }),
    service.from('tasks').select('project_id, status').not('project_id', 'is', null),
  ])

  if (error) {
    console.error('[api/projects GET]', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const openByProject = new Map<string, number>()
  const totalByProject = new Map<string, number>()
  for (const row of taskRows ?? []) {
    if (!row.project_id) continue
    totalByProject.set(row.project_id, (totalByProject.get(row.project_id) ?? 0) + 1)
    if (row.status === 'done' || row.status === 'archived') continue
    openByProject.set(row.project_id, (openByProject.get(row.project_id) ?? 0) + 1)
  }

  const withCounts = (projects ?? []).map((p) => ({
    ...p,
    open_task_count: openByProject.get(p.id) ?? 0,
    total_task_count: totalByProject.get(p.id) ?? 0,
  }))
  return NextResponse.json({ projects: withCounts })
}

// POST /api/projects — create. position defaults to the number of active
// projects (appended to the end of the rail).
export async function POST(request: Request) {
  const auth = await requireProjectUser()
  if (auth.error) return auth.error

  const parsed = createSchema.safeParse(await request.json().catch(() => ({})))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join('; ') }, { status: 400 })
  }

  const service = createServiceClient()
  const { count } = await service
    .from('projects')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'active')

  const { data, error } = await service
    .from('projects')
    .insert({
      name: parsed.data.name,
      color: parsed.data.color ?? DEFAULT_PROJECT_COLOR,
      position: count ?? 0,
    })
    .select('*')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: error?.message ?? 'Project insert failed' }, { status: 500 })
  }

  return NextResponse.json({ project: { ...data, open_task_count: 0 } })
}
