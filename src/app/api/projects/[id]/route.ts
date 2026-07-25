import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createServiceClient } from '@/lib/supabase/service'
import { PROJECT_COLOR_HEXES } from '@/features/projects/palette'
import { requireProjectUser } from '@/lib/project-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const reassignmentSchema = z.object({
  taskId: z.string().uuid(),
  projectId: z.string().uuid().nullable(),
})

const patchSchema = z.object({
  name: z.string().trim().min(1).optional(),
  color: z.enum(PROJECT_COLOR_HEXES as [string, ...string[]]).optional(),
  position: z.number().int().min(0).optional(),
  // status drives the close/reopen workflow. Closing may carry per-task
  // reassignments (each open task → another project or null) applied first,
  // atomically-ish (best-effort sequential; the whole thing is owner-only).
  status: z.enum(['active', 'closed']).optional(),
  reassignments: z.array(reassignmentSchema).optional(),
})

// PATCH /api/projects/:id — rename / recolor / reorder / close / reopen.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireProjectUser()
  if (auth.error) return auth.error

  const { id } = await params
  const parsed = patchSchema.safeParse(await request.json().catch(() => ({})))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join('; ') }, { status: 400 })
  }
  const body = parsed.data
  const service = createServiceClient()

  // Closing: reassign the chosen open tasks BEFORE flipping the project closed,
  // so a task never ends up pointing at a closed project.
  if (body.status === 'closed' && body.reassignments?.length) {
    for (const r of body.reassignments) {
      const { error: reErr } = await service
        .from('tasks')
        .update({ project_id: r.projectId })
        .eq('id', r.taskId)
      if (reErr) {
        return NextResponse.json({ error: `Reassign failed: ${reErr.message}` }, { status: 500 })
      }
    }
  }

  const update: Record<string, unknown> = {}
  if (body.name !== undefined) update.name = body.name
  if (body.color !== undefined) update.color = body.color
  if (body.position !== undefined) update.position = body.position
  if (body.status !== undefined) {
    update.status = body.status
    update.closed_at = body.status === 'closed' ? new Date().toISOString() : null
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: 'Nothing to update' }, { status: 400 })
  }

  const { data, error } = await service
    .from('projects')
    .update(update)
    .eq('id', id)
    .select('*')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ project: data })
}

// DELETE /api/projects/:id — the FK is on delete set null, so this
// cascade-unassigns the project's tasks (they survive) rather than deleting them.
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireProjectUser()
  if (auth.error) return auth.error

  const { id } = await params
  const service = createServiceClient()
  const { error } = await service.from('projects').delete().eq('id', id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
