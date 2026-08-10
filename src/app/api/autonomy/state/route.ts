import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getUserRole } from '@/lib/auth-utils'
import { getModuleState } from '@/lib/modules'
import { getActiveCatalog } from '@/features/autonomy/data/server'
import { ensureProjectForName } from '@/features/projects/lib/ensure-project'
import type { AutonomyJobState, AutonomyLinkedKind } from '@/features/autonomy/types'

/**
 * /api/autonomy/state — per-installation overlay state for the autonomy-map
 * board (PRP 04). GET is any signed-in role (the board is shared/read for
 * everyone, D8); PATCH is owner/admin only.
 *
 * Auth (both methods, mirrors /api/finanzas): session with owner/admin role
 * for writes (any role for reads), OR bearer OPENCLAW_GATEWAY_TOKEN so PRP 07's
 * agent actions route through this same handler rather than a parallel one.
 *
 * Linking (linked_kind/linked_ref/linked_label) is PRP 06's job — the
 * columns exist on the row (this PRP's migration) but this route does not
 * accept them yet. This PATCH body is deliberately just
 * { jobId, status?, notes?, selfReported? }.
 */

const MODULE_DISABLED_MESSAGE = 'The autonomy module is disabled for this installation'

async function moduleEnabled(): Promise<boolean> {
  return (await getModuleState('autonomy')).enabled
}

function isBearerAuthorized(request: Request): boolean {
  const authHeader = request.headers.get('authorization')
  const expectedToken = process.env.OPENCLAW_GATEWAY_TOKEN
  return !!expectedToken && authHeader?.replace('Bearer ', '') === expectedToken
}

interface SessionInfo {
  userId: string | null
  role: string | null
}

async function getSession(): Promise<SessionInfo> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { userId: null, role: null }
  const role = await getUserRole(user.id)
  return { userId: user.id, role }
}

interface AutonomyStateRow {
  job_id: string
  status: 'not_started' | 'in_development' | 'live'
  notes: string | null
  linked_kind: AutonomyLinkedKind | null
  linked_ref: string | null
  linked_label: string | null
  self_reported: boolean
  project_id: string | null
  updated_by: string | null
  updated_at: string
}

function rowToState(row: AutonomyStateRow): AutonomyJobState {
  return {
    jobId: row.job_id,
    status: row.status,
    notes: row.notes,
    linkedKind: row.linked_kind,
    linkedRef: row.linked_ref,
    linkedLabel: row.linked_label,
    selfReported: row.self_reported,
    projectId: row.project_id,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  }
}

export async function GET(request: NextRequest) {
  if (!(await moduleEnabled())) {
    return NextResponse.json({ error: MODULE_DISABLED_MESSAGE }, { status: 404 })
  }

  if (!isBearerAuthorized(request)) {
    const { userId } = await getSession()
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Scoped to the active catalog (autonomy-family-mode PRP 05) — the
  // inactive mode's rows stop shipping to the browser entirely, rather than
  // relying on the client-side left-join-from-the-catalog to hide them.
  const catalog = await getActiveCatalog()
  const service = createServiceClient()
  const { data, error } = await service
    .from('autonomy_job_state')
    .select('*')
    .eq('catalog', catalog.mode)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ state: (data as AutonomyStateRow[] | null ?? []).map(rowToState) })
}

const patchSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(['not_started', 'in_development', 'live']).optional(),
  notes: z.string().nullable().optional(),
  selfReported: z.boolean().optional(),
  projectId: z.string().nullable().optional(),
  /** autonomy-build-job-handoff PRP 02 — server-side find-or-create, keyed on
   * the row's own project_id. The client never supplies a project NAME: that
   * is what makes this immune to renames and to the cold-load race. */
  ensureProject: z.boolean().optional(),
  /** Locale for the derived project name when ensureProject creates one.
   * Only affects the FIRST creation — after that project_id makes it
   * idempotent regardless of who clicks. */
  locale: z.enum(['es', 'en']).optional(),
  link: z.object({
    // 'tool'/'api' added by agent-blueprint-taxonomy PRP 04, which updated the
    // migration, the daemon tool and /api/openclaw/action but missed this
    // route — the browser's own path (autonomy-build-job-handoff F8).
    kind: z.enum(['skill', 'agent', 'cron', 'tool', 'api']),
    ref: z.string().min(1),
    label: z.string().min(1),
  }).optional(),
  unlink: z.boolean().optional(),
})

export async function PATCH(request: NextRequest) {
  if (!(await moduleEnabled())) {
    return NextResponse.json({ error: MODULE_DISABLED_MESSAGE }, { status: 404 })
  }

  const bearer = isBearerAuthorized(request)
  let actorId: string | null = null
  if (!bearer) {
    const { userId, role } = await getSession()
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (role !== 'owner' && role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    actorId = userId
  }

  const body = await request.json().catch(() => null)
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid body', details: parsed.error.issues }, { status: 400 })
  }
  const { jobId, status, notes, selfReported, link, unlink, projectId, ensureProject, locale } = parsed.data

  // Catalog-id validation: the guard that keeps the events table meaningful
  // (PRP 04) — an unknown id is rejected, never silently upserted. Resolved
  // against the ACTIVE catalog (autonomy-family-mode PRP 01) so a family job
  // id is accepted only while family mode is active, and vice versa — this
  // is what makes PRP 05's per-catalog state scoping trustworthy.
  const catalog = await getActiveCatalog()
  const job = catalog.getJob(jobId, locale ?? 'es')
  if (!job) {
    return NextResponse.json({ error: `Unknown job id: ${jobId}` }, { status: 400 })
  }

  // F6, server-side: always_on jobs stay human by design (the catalog
  // validator enforces autonomy:'manual' + blueprint:null on every one of
  // them). The UI hides the button; this makes it a real rule, not a
  // cosmetic one.
  if (ensureProject && job.presentation === 'always_on') {
    return NextResponse.json(
      { error: 'Always-on jobs cannot be built — they stay human by design' },
      { status: 422 },
    )
  }

  const service = createServiceClient()
  const { data: existingRow } = await service
    .from('autonomy_job_state')
    .select('*')
    .eq('job_id', jobId)
    .maybeSingle()
  const existing = existingRow as AutonomyStateRow | null

  let nextStatus = status ?? existing?.status ?? 'not_started'
  const nextNotes = notes !== undefined ? notes : (existing?.notes ?? null)
  let nextSelfReported = selfReported !== undefined ? selfReported : (existing?.self_reported ?? false)
  let nextProjectId = projectId !== undefined ? projectId : (existing?.project_id ?? null)

  if (ensureProject) {
    const outcome = await ensureProjectForName(service, job.name, nextProjectId)
    if (outcome.error) {
      return NextResponse.json({ error: outcome.error }, { status: 500 })
    }
    nextProjectId = outcome.projectId
  }

  let nextLinkedKind = existing?.linked_kind ?? null
  let nextLinkedRef = existing?.linked_ref ?? null
  let nextLinkedLabel = existing?.linked_label ?? null

  if (unlink) {
    nextLinkedKind = null
    nextLinkedRef = null
    nextLinkedLabel = null
  } else if (link) {
    // A manually entered tool/API remains valid evidence when it has no
    // Connected Action record. If it does match one, however, honor that
    // Action's lifecycle instead of letting an inactive/revoked capability
    // look like current proof through this browser route.
    if (link.kind === 'tool') {
      const { data: knownAction, error } = await service
        .from('daemon_custom_actions')
        .select('name, is_active, connection_revoked_at')
        .eq('id', link.ref)
        .maybeSingle()
      if (error) return NextResponse.json({ error: 'Could not validate Action evidence' }, { status: 503 })
      if (knownAction && (!knownAction.is_active || knownAction.connection_revoked_at !== null)) {
        return NextResponse.json({ error: `Connected Action "${knownAction.name}" is inactive or revoked and cannot be linked as evidence.` }, { status: 422 })
      }
    }
    nextLinkedKind = link.kind
    nextLinkedRef = link.ref
    nextLinkedLabel = link.label
    nextSelfReported = false
  }

  // Unlinking a job's only evidence can't leave it dishonestly "live" — but
  // rejecting the unlink outright (the old behavior) meant removing a
  // stale/wrong link from a live job was simply impossible via this route.
  // Downgrade instead: the job demonstrably had real work behind it to get
  // to 'live', so 'in_development' rather than resetting all the way to
  // 'not_started'.
  if (unlink && nextStatus === 'live' && !nextSelfReported) {
    nextStatus = 'in_development'
  }

  // Evidence rule (PRP 04 §"the live confirmation"): marking a job live with
  // no linked artifact requires an explicit self-report, server-side, so the
  // agent (PRP 07) cannot route around it either. The unlink case above
  // already resolves itself before reaching here; this still guards a
  // direct `status: 'live'` request with no link/self-report.
  if (nextStatus === 'live' && !nextLinkedRef && !nextSelfReported) {
    return NextResponse.json(
      { error: 'Marking a job live with no linked artifact requires selfReported: true' },
      { status: 422 },
    )
  }

  // Stamped on both rows (autonomy-family-mode PRP 05) — this is what makes
  // the `catalog` column trustworthy rather than merely present: paired
  // with the getJob() guard above (rejects a family id while business is
  // active, and vice versa), a row can never be written under the wrong
  // catalog.
  const events: { job_id: string; kind: string; from_value: string | null; to_value: string | null; actor_id: string | null; catalog: string }[] = []
  if (status !== undefined && status !== (existing?.status ?? 'not_started')) {
    events.push({ job_id: jobId, kind: 'status', from_value: existing?.status ?? null, to_value: status, actor_id: actorId, catalog: catalog.mode })
  } else if (unlink && nextStatus !== (existing?.status ?? 'not_started')) {
    // The auto-downgrade above, not a status the caller asked for directly —
    // still worth an audit trail entry so "why did this drop out of live"
    // has an answer.
    events.push({ job_id: jobId, kind: 'status', from_value: existing?.status ?? null, to_value: nextStatus, actor_id: actorId, catalog: catalog.mode })
  }
  if (notes !== undefined && notes !== (existing?.notes ?? null)) {
    events.push({ job_id: jobId, kind: 'note', from_value: existing?.notes ?? null, to_value: notes, actor_id: actorId, catalog: catalog.mode })
  }
  if (unlink && existing?.linked_ref) {
    events.push({ job_id: jobId, kind: 'unlink', from_value: existing.linked_ref, to_value: null, actor_id: actorId, catalog: catalog.mode })
  } else if (link) {
    events.push({ job_id: jobId, kind: 'link', from_value: existing?.linked_ref ?? null, to_value: link.ref, actor_id: actorId, catalog: catalog.mode })
  }

  const row = {
    job_id: jobId,
    status: nextStatus,
    notes: nextNotes,
    linked_kind: nextLinkedKind,
    linked_ref: nextLinkedRef,
    linked_label: nextLinkedLabel,
    self_reported: nextSelfReported,
    project_id: nextProjectId,
    updated_by: actorId,
    catalog: catalog.mode,
  }

  const { data: saved, error } = await service
    .from('autonomy_job_state')
    .upsert(row, { onConflict: 'job_id' })
    .select()
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (events.length > 0) {
    await service.from('autonomy_job_events').insert(events)
  }

  return NextResponse.json({ state: rowToState(saved as AutonomyStateRow) })
}
