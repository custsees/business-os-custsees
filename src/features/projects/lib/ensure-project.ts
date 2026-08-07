import type { createServiceClient } from '@/lib/supabase/service'
import { PROJECT_COLOR_HEXES } from '../palette'

type ServiceClient = ReturnType<typeof createServiceClient>

export interface EnsureProjectResult {
  projectId: string | null
  created: boolean
  error?: string
}

/**
 * Find-or-create the project a job's work is filed under
 * (autonomy-build-job-handoff PRP 02).
 *
 * Keyed on the caller's stored project id, NOT on the project name: name
 * matching was the old client-side approach and it duplicated on a cold load,
 * broke on rename, and happily reused a closed project. An existing id is
 * reused only when that row still exists AND is active — a closed project
 * yields a fresh one rather than silently filing new work into a closed bucket.
 */
export async function ensureProjectForName(
  service: ServiceClient,
  name: string,
  existingProjectId: string | null,
): Promise<EnsureProjectResult> {
  if (existingProjectId) {
    const { data } = await service
      .from('projects')
      .select('id, status')
      .eq('id', existingProjectId)
      .maybeSingle()
    if (data && data.status === 'active') {
      return { projectId: data.id, created: false }
    }
  }

  // Palette rotation mirrors handleCreateProject
  // (src/app/api/openclaw/action/route.ts).
  const { count } = await service
    .from('projects')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'active')
  const idx = (count ?? 0) % PROJECT_COLOR_HEXES.length

  const { data: project, error } = await service
    .from('projects')
    .insert({ name, color: PROJECT_COLOR_HEXES[idx], position: count ?? 0 })
    .select('id')
    .single()

  if (error || !project) {
    return { projectId: null, created: false, error: error?.message ?? 'Failed to create project' }
  }
  return { projectId: project.id, created: true }
}
