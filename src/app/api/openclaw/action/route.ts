import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { taskAssignedTitle } from '@/lib/notifications'
import { PROJECT_COLOR_HEXES } from '@/features/projects/palette'
import webpush from 'web-push'
import { z } from 'zod'
import type { JobFilter } from '@/features/autonomy/data'
import { getActiveCatalog } from '@/features/autonomy/data/server'
import { unknownFleetToolIds } from '@/lib/agent-fleet-validation'
import { containsRecognizedConnectionSecret } from '@/lib/custom-actions/secrets'

// ---------------------------------------------------------------------------
// VAPID (lazy init for push notifications)
// ---------------------------------------------------------------------------

let vapidReady = false
function ensureVapid() {
  if (vapidReady) return false
  const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '').trim()
  const privateKey = (process.env.VAPID_PRIVATE_KEY ?? '').trim()
  if (!publicKey || !privateKey) return false
  webpush.setVapidDetails(
    `mailto:${(process.env.VAPID_EMAIL ?? 'admin@example.com').trim()}`,
    publicKey,
    privateKey,
  )
  vapidReady = true
  return true
}

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

const baseSchema = z.object({
  agentId: z.string().optional(),
})

const createTaskSchema = baseSchema.extend({
  action: z.literal('create_task'),
  title: z.string().min(1),
  description: z.string().optional().default(''),
  status: z.enum(['backlog', 'todo', 'in_progress', 'done', 'archived']).optional().default('backlog'),
  tags: z.array(z.string()).optional().default([]),
  assignTo: z.string().optional(),
  // Project name (case-insensitive, active projects only). Unknown ⇒ the handler
  // returns an error listing the available names so the agent can decide.
  project: z.string().optional(),
})

const updateTaskSchema = baseSchema.extend({
  action: z.literal('update_task'),
  taskId: z.string().uuid(),
  title: z.string().optional(),
  description: z.string().optional(),
  status: z.enum(['backlog', 'todo', 'in_progress', 'done', 'archived']).optional(),
  tags: z.array(z.string()).optional(),
  // Project name to (re)assign, or null to clear. Unknown name ⇒ error.
  project: z.string().nullable().optional(),
})

const queryTasksSchema = baseSchema.extend({
  action: z.literal('query_tasks'),
  status: z.enum(['backlog', 'todo', 'in_progress', 'done', 'archived']).optional(),
  project: z.string().optional(),
  limit: z.number().int().min(1).max(50).optional().default(20),
})

const createProjectSchema = baseSchema.extend({
  action: z.literal('create_project'),
  name: z.string().min(1),
  color: z.string().optional(),
})

const queryProjectsSchema = baseSchema.extend({
  action: z.literal('query_projects'),
  includeClosed: z.boolean().optional().default(false),
})

const updateProjectSchema = baseSchema.extend({
  action: z.literal('update_project'),
  project: z.string().min(1), // name or id of the target
  name: z.string().optional(),
  color: z.string().optional(),
  status: z.enum(['active', 'closed']).optional(),
})

const logActivitySchema = baseSchema.extend({
  action: z.literal('log_activity'),
  type: z.string().min(1),
  message: z.string().min(1),
  taskId: z.string().uuid().optional(),
})

const updateAgentSchema = baseSchema.extend({
  action: z.literal('update_agent'),
  targetAgent: z.string().min(1),
  status: z.enum(['idle', 'active', 'blocked']).optional(),
})

const queryAgentsSchema = baseSchema.extend({
  action: z.literal('query_agents'),
})

const logConversationSchema = baseSchema.extend({
  action: z.literal('log_conversation'),
  prompt: z.string().min(1),
  response: z.string().min(1),
  source: z.string().optional().default('business-os'),
})

const queryJobsSchema = baseSchema.extend({
  action: z.literal('query_jobs'),
  department: z.string().optional(),
  autonomy: z.enum(['manual', 'assisted', 'autonomous']).optional(),
  status: z.enum(['not_started', 'in_development', 'live']).optional(),
  presentation: z.enum(['staged', 'always_on']).optional(),
})

const updateJobStatusSchema = baseSchema.extend({
  action: z.literal('update_job_status'),
  jobId: z.string().min(1),
  status: z.enum(['not_started', 'in_development', 'live']).optional(),
  notes: z.string().nullable().optional(),
  selfReported: z.boolean().optional(),
})

const linkJobSchema = baseSchema.extend({
  action: z.literal('link_job'),
  jobId: z.string().min(1),
  link: z.object({
    // 'tool'/'api' added by agent-blueprint-taxonomy PRP 04 — no fleet
    // inventory backs either, see handleLinkJob's validation branch below.
    kind: z.enum(['skill', 'agent', 'cron', 'tool', 'api']),
    ref: z.string().min(1),
    label: z.string().min(1),
  }).optional(),
  unlink: z.boolean().optional(),
})

const queryBlueprintsSchema = baseSchema.extend({
  action: z.literal('query_blueprints'),
  department: z.string().optional(),
})

const createSkillSchema = baseSchema.extend({
  action: z.literal('create_skill'),
  id: z.string().min(1).regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).refine((value) => !containsRecognizedConnectionSecret(value), 'recognized_connection_secret'),
  description: z.string().optional().refine((value) => value === undefined || !containsRecognizedConnectionSecret(value), 'recognized_connection_secret'),
  category: z.string().optional().refine((value) => value === undefined || !containsRecognizedConnectionSecret(value), 'recognized_connection_secret'),
  tools: z.array(z.string()).optional().default([]),
  prompt: z.string().min(1).refine((value) => !containsRecognizedConnectionSecret(value), 'recognized_connection_secret'),
})

const actionSchema = z.discriminatedUnion('action', [
  createTaskSchema,
  updateTaskSchema,
  queryTasksSchema,
  createProjectSchema,
  queryProjectsSchema,
  updateProjectSchema,
  logActivitySchema,
  updateAgentSchema,
  queryAgentsSchema,
  logConversationSchema,
  queryJobsSchema,
  updateJobStatusSchema,
  linkJobSchema,
  queryBlueprintsSchema,
  createSkillSchema,
])

type ActionPayload = z.infer<typeof actionSchema>

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function resolveAgentId(
  supabase: ReturnType<typeof createServiceClient>,
  agentKey: string,
): Promise<string | null> {
  // Try session_key first
  const { data: byKey } = await supabase
    .from('board_teammates')
    .select('id')
    .eq('session_key', agentKey)
    .limit(1)
    .single()
  if (byKey) return byKey.id

  // Try name (case-insensitive)
  const { data: byName } = await supabase
    .from('board_teammates')
    .select('id')
    .ilike('name', agentKey)
    .limit(1)
    .single()
  if (byName) return byName.id

  // Try UUID directly
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (uuidRegex.test(agentKey)) return agentKey

  return null
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Resolve a project name (case-insensitive, active only) or id to its id.
// Returns { id } on hit, or { available } (the active project names) on miss so
// the caller can build a helpful error and the agent can decide what to do.
async function resolveProjectId(
  supabase: ReturnType<typeof createServiceClient>,
  key: string,
): Promise<{ id: string } | { available: string[] }> {
  if (UUID_RE.test(key)) {
    const { data } = await supabase.from('projects').select('id').eq('id', key).limit(1).single()
    if (data) return { id: data.id }
  }
  const { data: active } = await supabase
    .from('projects')
    .select('id, name')
    .eq('status', 'active')
    .order('position')
  const match = (active ?? []).find((p) => p.name.toLowerCase() === key.trim().toLowerCase())
  if (match) return { id: match.id }
  return { available: (active ?? []).map((p) => p.name) }
}

// ---------------------------------------------------------------------------
// Action handlers
// ---------------------------------------------------------------------------

async function handleCreateTask(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof createTaskSchema>,
) {
  let projectId: string | null = null
  if (payload.project) {
    const resolved = await resolveProjectId(supabase, payload.project)
    if ('available' in resolved) {
      return { error: `Project "${payload.project}" not found. Available: ${resolved.available.join(', ') || '(none)'}` }
    }
    projectId = resolved.id
  }

  const { data: task, error } = await supabase
    .from('tasks')
    .insert({
      title: payload.title,
      description: payload.description,
      status: payload.status,
      tags: payload.tags,
      project_id: projectId,
    })
    .select('id, title, status, created_at')
    .single()

  if (error || !task) {
    return { error: error?.message ?? 'Failed to create task' }
  }

  // Assign agent if requested
  if (payload.assignTo) {
    const assigneeId = await resolveAgentId(supabase, payload.assignTo)
    if (assigneeId) {
      await supabase.from('task_assignees').insert({
        task_id: task.id,
        agent_id: assigneeId,
      })

      // Send push notification to the assigned agent's linked user
      try {
        const { data: agent } = await supabase
          .from('board_teammates')
          .select('user_id')
          .eq('id', assigneeId)
          .single()

        if (agent?.user_id) {
          ensureVapid()
          const [{ data: subs }, { data: recipientProfile }] = await Promise.all([
            supabase.from('push_subscriptions').select('endpoint, p256dh, auth').eq('user_id', agent.user_id),
            supabase.from('profiles').select('locale').eq('id', agent.user_id).single(),
          ])

          if (subs?.length) {
            const pushPayload = JSON.stringify({
              title: taskAssignedTitle(recipientProfile?.locale),
              body: task.title,
              url: '/board',
              tag: `task-assigned-${task.id}`,
              icon: '/icon.svg',
            })
            await Promise.allSettled(
              subs.map((sub) =>
                webpush.sendNotification(
                  { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                  pushPayload,
                ),
              ),
            )
          }
        }
      } catch (pushErr) {
        console.error('[openclaw/action] Push notification failed:', pushErr)
      }
    }
  }

  // Log activity
  if (payload.agentId) {
    const actorId = await resolveAgentId(supabase, payload.agentId)
    if (actorId) {
      await supabase.from('activities').insert({
        type: 'task_created',
        agent_id: actorId,
        message: `created task "${task.title}"`,
        target_id: task.id,
      })
    }
  }

  return { task }
}

async function handleUpdateTask(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof updateTaskSchema>,
) {
  const updates: Record<string, unknown> = {}
  if (payload.title !== undefined) updates.title = payload.title
  if (payload.description !== undefined) updates.description = payload.description
  if (payload.status !== undefined) updates.status = payload.status
  if (payload.tags !== undefined) updates.tags = payload.tags
  if (payload.project !== undefined) {
    if (payload.project === null) {
      updates.project_id = null
    } else {
      const resolved = await resolveProjectId(supabase, payload.project)
      if ('available' in resolved) {
        return { error: `Project "${payload.project}" not found. Available: ${resolved.available.join(', ') || '(none)'}` }
      }
      updates.project_id = resolved.id
    }
  }

  if (Object.keys(updates).length === 0) {
    return { error: 'No fields to update' }
  }

  const { data: task, error } = await supabase
    .from('tasks')
    .update(updates)
    .eq('id', payload.taskId)
    .select('id, title, status, updated_at')
    .single()

  if (error || !task) {
    return { error: error?.message ?? 'Failed to update task' }
  }

  // Log activity
  if (payload.agentId) {
    const actorId = await resolveAgentId(supabase, payload.agentId)
    if (actorId) {
      const changes = Object.keys(updates).join(', ')
      await supabase.from('activities').insert({
        type: 'task_updated',
        agent_id: actorId,
        message: `updated ${changes} on "${task.title}"`,
        target_id: task.id,
      })
    }
  }

  return { task }
}

async function handleQueryTasks(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof queryTasksSchema>,
) {
  let query = supabase
    .from('tasks')
    .select('id, title, status, tags, project_id, started_at, created_at, updated_at')
    .order('updated_at', { ascending: false })
    .limit(payload.limit)

  if (payload.status) {
    query = query.eq('status', payload.status)
  }

  if (payload.project) {
    const resolved = await resolveProjectId(supabase, payload.project)
    if ('available' in resolved) {
      return { error: `Project "${payload.project}" not found. Available: ${resolved.available.join(', ') || '(none)'}` }
    }
    query = query.eq('project_id', resolved.id)
  }

  const { data: tasks, error } = await query

  if (error) {
    return { error: error.message }
  }

  return { tasks: tasks ?? [] }
}

async function handleCreateProject(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof createProjectSchema>,
) {
  // Pick a palette color: honor an explicit valid one, else rotate by count.
  const { count } = await supabase
    .from('projects')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'active')
  const idx = (count ?? 0) % PROJECT_COLOR_HEXES.length
  const color = payload.color && PROJECT_COLOR_HEXES.includes(payload.color)
    ? payload.color
    : PROJECT_COLOR_HEXES[idx]

  const { data: project, error } = await supabase
    .from('projects')
    .insert({ name: payload.name, color, position: count ?? 0 })
    .select('id, name, color, status')
    .single()

  if (error || !project) {
    return { error: error?.message ?? 'Failed to create project' }
  }
  return { project }
}

async function handleQueryProjects(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof queryProjectsSchema>,
) {
  let query = supabase.from('projects').select('id, name, color, status, closed_at').order('position')
  if (!payload.includeClosed) query = query.eq('status', 'active')
  const { data: projects, error } = await query
  if (error) return { error: error.message }

  // Attach an open-task count per project (same rule as the app's GET).
  const { data: taskRows } = await supabase
    .from('tasks')
    .select('project_id, status')
    .not('project_id', 'is', null)
  const openByProject = new Map<string, number>()
  for (const row of taskRows ?? []) {
    if (!row.project_id || row.status === 'done' || row.status === 'archived') continue
    openByProject.set(row.project_id, (openByProject.get(row.project_id) ?? 0) + 1)
  }
  return {
    projects: (projects ?? []).map((p) => ({ ...p, open_task_count: openByProject.get(p.id) ?? 0 })),
  }
}

async function handleUpdateProject(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof updateProjectSchema>,
) {
  const resolved = await resolveProjectId(supabase, payload.project)
  if ('available' in resolved) {
    return { error: `Project "${payload.project}" not found. Available: ${resolved.available.join(', ') || '(none)'}` }
  }

  const updates: Record<string, unknown> = {}
  if (payload.name !== undefined) updates.name = payload.name
  if (payload.color !== undefined && PROJECT_COLOR_HEXES.includes(payload.color)) updates.color = payload.color
  if (payload.status !== undefined) {
    updates.status = payload.status
    updates.closed_at = payload.status === 'closed' ? new Date().toISOString() : null
  }
  if (Object.keys(updates).length === 0) {
    return { error: 'No fields to update' }
  }

  // Closing via the agent unassigns the project's still-open tasks (the fine
  // per-task reassignment lives in the UI's close modal).
  if (payload.status === 'closed') {
    await supabase
      .from('tasks')
      .update({ project_id: null })
      .eq('project_id', resolved.id)
      .not('status', 'in', '("done","archived")')
  }

  const { data: project, error } = await supabase
    .from('projects')
    .update(updates)
    .eq('id', resolved.id)
    .select('id, name, color, status')
    .single()

  if (error || !project) {
    return { error: error?.message ?? 'Failed to update project' }
  }
  return { project }
}

async function handleLogActivity(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof logActivitySchema>,
) {
  const agentId = payload.agentId
    ? await resolveAgentId(supabase, payload.agentId)
    : null

  if (!agentId) {
    return { error: 'Could not resolve agent' }
  }

  const { data: activity, error } = await supabase
    .from('activities')
    .insert({
      type: payload.type,
      agent_id: agentId,
      message: payload.message,
      target_id: payload.taskId ?? null,
    })
    .select('id, type, message, created_at')
    .single()

  if (error || !activity) {
    return { error: error?.message ?? 'Failed to log activity' }
  }

  return { activity }
}

async function handleUpdateAgent(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof updateAgentSchema>,
) {
  const targetId = await resolveAgentId(supabase, payload.targetAgent)
  if (!targetId) {
    return { error: `Agent "${payload.targetAgent}" not found` }
  }

  const updates: Record<string, unknown> = {}
  if (payload.status !== undefined) updates.status = payload.status

  if (Object.keys(updates).length === 0) {
    return { error: 'No fields to update' }
  }

  const { data: agent, error } = await supabase
    .from('board_teammates')
    .update(updates)
    .eq('id', targetId)
    .select('id, name, status, updated_at')
    .single()

  if (error || !agent) {
    return { error: error?.message ?? 'Failed to update agent' }
  }

  return { agent }
}

async function handleQueryAgents(
  supabase: ReturnType<typeof createServiceClient>,
) {
  const { data: agents, error } = await supabase
    .from('board_teammates')
    .select('id, name, title, status, session_key, current_task_id, updated_at')
    .order('name')

  if (error) {
    return { error: error.message }
  }

  return { agents: agents ?? [] }
}

async function handleLogConversation(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof logConversationSchema>,
) {
  const agentId = payload.agentId
    ? await resolveAgentId(supabase, payload.agentId)
    : null

  const { data: conv, error } = await supabase
    .from('conversations')
    .insert({
      run_id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      agent_id: agentId,
      prompt: payload.prompt,
      response: payload.response,
      source: payload.source,
      status: 'done',
    })
    .select('id, run_id, status, created_at')
    .single()

  if (error || !conv) {
    return { error: error?.message ?? 'Failed to log conversation' }
  }

  return { conversation: conv }
}

// ---------------------------------------------------------------------------
// Autonomy handlers
// ---------------------------------------------------------------------------

async function handleQueryJobs(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof queryJobsSchema>,
) {
  const filter: JobFilter = {}
  if (payload.department) filter.department = payload.department
  if (payload.autonomy) filter.autonomy = payload.autonomy
  if (payload.presentation) filter.presentation = payload.presentation

  // Reads through the ACTIVE catalog now (autonomy-family-mode PRP 01), so
  // this returns family jobs while family mode is on instead of always the
  // business ones. Locale is still hardcoded 'es': neither this route's zod
  // schema nor the daemon's queryJobsTool passes one, and there's no
  // installation-wide locale resolver for a bearer-token call with no user
  // session to key off of (src/i18n/getLocale.ts reads cookies/headers,
  // which don't exist here). TODO(autonomy-family-mode PRP 01): thread a
  // real locale through once that plumbing exists — out of scope for a
  // catalog-seam refactor.
  const catalog = await getActiveCatalog()
  const jobs = catalog.getJobs('es', filter)

  const { data: stateRows, error } = await supabase.from('autonomy_job_state').select('*')
  if (error) return { error: error.message }

  const stateMap = new Map((stateRows || []).map((r) => [r.job_id, r]))

  const resultJobs = jobs.map((j) => {
    const s = stateMap.get(j.id)
    return {
      id: j.id,
      name: j.name,
      department: j.department,
      autonomy: j.autonomy,
      presentation: j.presentation,
      // agent-blueprint-taxonomy PRP 04: the owning blueprint's id + name,
      // not just the raw catalog fields this already returned. null for
      // always_on jobs (they own no blueprint by catalog invariant).
      blueprint: j.blueprint ? { id: j.blueprint, name: j.blueprint_name } : null,
      status: s?.status ?? 'not_started',
      notes: s?.notes ?? null,
      linkedRef: s?.linked_ref ?? null,
    }
  })

  const finalJobs = payload.status ? resultJobs.filter((j) => j.status === payload.status) : resultJobs

  const countStaged = finalJobs.filter((j) => j.presentation === 'staged').length
  const countAlwaysOn = finalJobs.filter((j) => j.presentation === 'always_on').length

  return {
    jobs: finalJobs,
    counts: { staged: countStaged, always_on: countAlwaysOn },
  }
}

// agent-blueprint-taxonomy PRP 04. Mirrors handleQueryJobs's shape: reads
// through the active catalog (business/family per installation mode, same
// locale caveat — no per-request locale to thread through a bearer-token
// call with no user session), joins in which agent_fleet_config rows
// declare each blueprint via blueprint_ids now that PRP 03 shipped it.
async function handleQueryBlueprints(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof queryBlueprintsSchema>,
) {
  const catalog = await getActiveCatalog()
  const allBlueprints = catalog.getBlueprints('es')

  const { data: agentRows, error } = await supabase
    .from('agent_fleet_config')
    .select('id, name, blueprint_ids')
    .eq('is_active', true)
  if (error) return { error: error.message }

  const agentsByBlueprint = new Map<string, { id: string; name: string }[]>()
  for (const row of agentRows ?? []) {
    for (const blueprintId of (row.blueprint_ids as string[] | null) ?? []) {
      const list = agentsByBlueprint.get(blueprintId) ?? []
      list.push({ id: row.id as string, name: row.name as string })
      agentsByBlueprint.set(blueprintId, list)
    }
  }

  const resultBlueprints = allBlueprints
    .map((b) => {
      const dept = catalog.getBlueprintDepartment(b.id, 'es')
      const jobs = catalog.getJobsByBlueprint(b.id, 'es')
      return {
        id: b.id,
        name: b.name,
        department: dept?.id ?? null,
        jobIds: jobs.map((j) => j.id),
        builtByAgents: agentsByBlueprint.get(b.id) ?? [],
      }
    })
    .filter((b) => !payload.department || b.department === payload.department)

  return { blueprints: resultBlueprints }
}

async function handleUpdateJobStatus(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof updateJobStatusSchema>,
) {
  const res = await fetch(`${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/api/autonomy/state`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENCLAW_GATEWAY_TOKEN}`,
    },
    body: JSON.stringify({
      jobId: payload.jobId,
      status: payload.status,
      notes: payload.notes,
      selfReported: payload.selfReported,
    }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) return { error: body.error ?? `Failed (${res.status})` }
  return { state: body.state }
}

async function handleLinkJob(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof linkJobSchema>,
) {
  // 'api' and unknown 'tool' refs remain valid manual evidence: a human may
  // link a code tool or API that is intentionally outside this product's
  // inventory. A ref that *does* resolve to a Connected Action is different:
  // do not let an inactive or revoked Action be presented as live evidence.
  // This preserves the historical/manual-tool contract without creating a
  // bypass for a known Action lifecycle state.
  if (payload.link?.kind === 'tool') {
    const { data: knownAction, error } = await supabase
      .from('daemon_custom_actions')
      .select('id, name, is_active, connection_revoked_at')
      .eq('id', payload.link.ref)
      .maybeSingle()
    if (error) return { error: `Could not validate Action evidence: ${error.message}` }
    if (knownAction && (!knownAction.is_active || knownAction.connection_revoked_at !== null)) {
      return { error: `Connected Action "${knownAction.name}" is inactive or revoked and cannot be linked as evidence.` }
    }
  }

  if (payload.link && (payload.link.kind === 'skill' || payload.link.kind === 'agent' || payload.link.kind === 'cron')) {
    const res = await fetch(`${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/api/deck/overview`, {
      headers: { Authorization: `Bearer ${process.env.OPENCLAW_GATEWAY_TOKEN}` },
    })
    const overview = await res.json().catch(() => null)
    if (!res.ok || !overview || !overview.inventory) {
      return { error: 'Failed to fetch fleet inventory to validate link' }
    }
    const inv = overview.inventory
    let valid = false
    if (payload.link.kind === 'skill') {
      valid = inv.skills.some((s: any) => s.name === payload.link!.ref)
    } else if (payload.link.kind === 'agent') {
      valid = inv.agents.some((a: any) => a.id === payload.link!.ref)
    } else if (payload.link.kind === 'cron') {
      valid = inv.crons.some((c: any) => c.id === payload.link!.ref)
    }
    if (!valid) {
      return { error: `Ref "${payload.link.ref}" of kind "${payload.link.kind}" does not exist in the live fleet inventory.` }
    }
  }

  const res = await fetch(`${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/api/autonomy/state`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENCLAW_GATEWAY_TOKEN}`,
    },
    body: JSON.stringify({ jobId: payload.jobId, link: payload.link, unlink: payload.unlink }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) return { error: body.error ?? `Failed (${res.status})` }
  return { state: body.state }
}

async function handleCreateSkill(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof createSkillSchema>,
) {
  const { data: existing } = await supabase
    .from('daemon_skills')
    .select('id')
    .eq('id', payload.id)
    .maybeSingle()

  if (existing) {
    return { error: `Skill with ID '${payload.id}' already exists` }
  }

  // Actions are installed app capabilities, not daemon-static tools. This
  // validation remains strict for Actions while a daemon outage may make only
  // the static allowlist temporarily unavailable.
  const badTools = await unknownFleetToolIds(payload.tools)
  if (badTools.length > 0) {
    return { error: `tools desconocidas: ${badTools.join(', ')}` }
  }

  const { error } = await supabase.from('daemon_skills').insert({
    id: payload.id,
    name: payload.name,
    description: payload.description ?? null,
    category: payload.category ?? null,
    tools: payload.tools,
    prompt: payload.prompt,
    is_active: true,
  })

  if (error) {
    return { error: error.message }
  }

  return { ok: true, id: payload.id }
}

// ---------------------------------------------------------------------------
// POST handler
// ---------------------------------------------------------------------------

export async function POST(request: Request) {
  try {
    // Auth
    const authHeader = request.headers.get('authorization')
    const expectedToken = process.env.OPENCLAW_GATEWAY_TOKEN

    if (!expectedToken) {
      return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 })
    }

    const token = authHeader?.replace('Bearer ', '')
    if (token !== expectedToken) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Parse
    const body: unknown = await request.json()
    const parseResult = actionSchema.safeParse(body)

    if (!parseResult.success) {
      return NextResponse.json(
        { error: 'Invalid payload', details: parseResult.error.format() },
        { status: 400 },
      )
    }

    const payload: ActionPayload = parseResult.data
    const supabase = createServiceClient()

    // Dispatch
    let result: Record<string, unknown>

    switch (payload.action) {
      case 'create_task':
        result = await handleCreateTask(supabase, payload)
        break
      case 'update_task':
        result = await handleUpdateTask(supabase, payload)
        break
      case 'query_tasks':
        result = await handleQueryTasks(supabase, payload)
        break
      case 'create_project':
        result = await handleCreateProject(supabase, payload)
        break
      case 'query_projects':
        result = await handleQueryProjects(supabase, payload)
        break
      case 'update_project':
        result = await handleUpdateProject(supabase, payload)
        break
      case 'log_activity':
        result = await handleLogActivity(supabase, payload)
        break
      case 'update_agent':
        result = await handleUpdateAgent(supabase, payload)
        break
      case 'query_agents':
        result = await handleQueryAgents(supabase)
        break
      case 'log_conversation':
        result = await handleLogConversation(supabase, payload)
        break
      case 'query_jobs':
        result = await handleQueryJobs(supabase, payload)
        break
      case 'update_job_status':
        result = await handleUpdateJobStatus(supabase, payload)
        break
      case 'link_job':
        result = await handleLinkJob(supabase, payload)
        break
      case 'query_blueprints':
        result = await handleQueryBlueprints(supabase, payload)
        break
      case 'create_skill':
        result = await handleCreateSkill(supabase, payload)
        break
    }

    const hasError = 'error' in result
    return NextResponse.json(
      { ok: !hasError, ...result },
      { status: hasError ? 400 : 200 },
    )
  } catch (err) {
    console.error('[openclaw/action] Unhandled error:', err)
    const message = err instanceof Error ? err.message : 'Internal server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
