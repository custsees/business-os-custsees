import { NextResponse } from 'next/server'
import { requireDeckUser } from '@/lib/deck-auth'
import { createServiceClient } from '@/lib/supabase/service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TASK_CAP = 400

// Datos del modo Proyectos del Mapa (PRP-04): proyectos + sus tareas (capadas —
// el grafo no necesita más; los proyectos hub muestran conteos completos).
export async function GET() {
  const { error } = await requireDeckUser()
  if (error) return error

  const service = createServiceClient()
  const [projectsRes, tasksRes] = await Promise.all([
    service.from('projects').select('id, name, color, status').order('position', { ascending: true }),
    service
      .from('tasks')
      .select('id, title, status, project_id')
      .neq('status', 'archived')
      .order('created_at', { ascending: false })
      .limit(TASK_CAP),
  ])

  if (projectsRes.error) {
    return NextResponse.json({ error: projectsRes.error.message }, { status: 500 })
  }
  return NextResponse.json({
    projects: projectsRes.data ?? [],
    tasks: tasksRes.data ?? [],
  })
}
