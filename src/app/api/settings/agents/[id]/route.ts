import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { createServiceClient } from '@/lib/supabase/service'
import { fetchToolAllowlist, invalidDelegateTargets, unknownBlueprints, unknownCustomActions, unknownTools } from '@/lib/agent-fleet-validation'
import { isDiscardableDraft } from '@/features/agents-admin/lib/hire'

const patchAgentSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  persona: z.string().optional(),
  model: z.string().min(1).optional(),
  effort: z.string().min(1).optional(),
  /** Solo `true` es aceptado — no hay forma directa de "quitar" el default, solo asignarlo a otro. */
  default: z.literal(true).optional(),
  /** Solo `true` es aceptado — para desactivar existe DELETE (soft-disable).
   * agent-blueprint-hiring-flow PRP 02: antes de esto, PATCH no tenía forma
   * de volver a activar un agente — un borrador de contratación (is_active:
   * false desde PRP 01) no tenía cómo salir de ese estado. */
  isActive: z.literal(true).optional(),
  tools: z.array(z.string()).nullable().optional(),
  skills: z.array(z.string()).nullable().optional(),
  canDelegateTo: z.array(z.string()).nullable().optional(),
  visibleToRoles: z.array(z.enum(['owner', 'admin', 'member'])).optional(),
  /** `null` explicitly clears back to the derived fallback; omit to leave unchanged. */
  avatar: z.string().max(8).nullable().optional(),
  color: z.string().max(32).nullable().optional(),
  category: z.string().nullable().optional(),
  /** `null` explicitly means "runs in every mode" (the carry-over rule in
   * 20260804010000_agent_fleet_mode.sql); omit to leave unchanged. */
  mode: z.enum(['business', 'family']).nullable().optional(),
  /** Catalog blueprint ids this agent is built from (agent-blueprint-
   * taxonomy PRP 03). `null` clears back to "not declared"; omit to leave
   * unchanged. */
  blueprintIds: z.array(z.string()).nullable().optional(),
  customActionIds: z.array(z.string()).nullable().optional(),
})

// PATCH /api/settings/agents/:id — partial patch, straight to Supabase
// (PRP 13 — was PUT, forwarded to the daemon's file-mutation endpoint,
// which no longer exists: agents.json is a read-only legacy fallback now).
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { id } = await params
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  const parsed = patchAgentSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join('; ') }, { status: 400 })
  }

  const supabase = createServiceClient()

  if ('tools' in parsed.data) {
    const allowlist = await fetchToolAllowlist()
    const badTools = unknownTools(parsed.data.tools, allowlist)
    if (badTools.length > 0) {
      return NextResponse.json({ error: `tools desconocidas: ${badTools.join(', ')}` }, { status: 400 })
    }
  }
  if ('blueprintIds' in parsed.data) {
    // Validate against the mode this row will have post-update: the mode
    // in this same payload if it's being changed, otherwise the row's
    // current, already-stored mode.
    let effectiveMode = parsed.data.mode
    if (effectiveMode === undefined) {
      const { data: row } = await supabase.from('agent_fleet_config').select('mode').eq('id', id).maybeSingle()
      effectiveMode = (row?.mode as 'business' | 'family' | null) ?? null
    }
    const badBlueprints = unknownBlueprints(parsed.data.blueprintIds, effectiveMode)
    if (badBlueprints.length > 0) {
      return NextResponse.json({ error: `blueprints desconocidos: ${badBlueprints.join(', ')}` }, { status: 400 })
    }
  }
  if ('customActionIds' in parsed.data) {
    const badActions = await unknownCustomActions(parsed.data.customActionIds)
    if (badActions.length > 0) return NextResponse.json({ error: `connected Actions inválidas: ${badActions.join(', ')}` }, { status: 400 })
  }
  if ('canDelegateTo' in parsed.data) {
    const { data: activeRows } = await supabase.from('agent_fleet_config').select('id').eq('is_active', true)
    const activeIds = new Set((activeRows ?? []).map((r) => r.id as string))
    const badDelegates = invalidDelegateTargets(id, parsed.data.canDelegateTo, activeIds)
    if (badDelegates.length > 0) {
      return NextResponse.json({ error: `canDelegateTo inválido: ${badDelegates.join(', ')}` }, { status: 400 })
    }
  }

  if (parsed.data.default === true) {
    // Two-step, not a single atomic statement: acceptable for this
    // admin-only, low-frequency action (mirrors the old PUT's "assigning
    // default elsewhere clears the previous one" contract).
    const { error: clearErr } = await supabase.from('agent_fleet_config').update({ is_default: false }).neq('id', id)
    if (clearErr) {
      return NextResponse.json({ error: clearErr.message }, { status: 400 })
    }
  }

  const updates: Record<string, unknown> = {}
  if (parsed.data.name !== undefined) updates.name = parsed.data.name
  if (parsed.data.description !== undefined) updates.description = parsed.data.description
  if (parsed.data.persona !== undefined) updates.persona = parsed.data.persona
  if (parsed.data.model !== undefined) updates.model = parsed.data.model
  if (parsed.data.effort !== undefined) updates.effort = parsed.data.effort
  if (parsed.data.default !== undefined) updates.is_default = parsed.data.default
  if (parsed.data.isActive !== undefined) updates.is_active = parsed.data.isActive
  if ('tools' in parsed.data) updates.tools = parsed.data.tools
  if ('skills' in parsed.data) updates.skills = parsed.data.skills
  if ('canDelegateTo' in parsed.data) updates.can_delegate_to = parsed.data.canDelegateTo ?? []
  if (parsed.data.visibleToRoles !== undefined) updates.visible_to_roles = parsed.data.visibleToRoles
  if ('avatar' in parsed.data) updates.avatar = parsed.data.avatar
  if ('color' in parsed.data) updates.color = parsed.data.color
  // `in` rather than `!== undefined`: an explicit null must reach the column
  // to clear a mode back to "every mode", same as avatar/color above.
  if ('category' in parsed.data) updates.category = parsed.data.category
  if ('mode' in parsed.data) updates.mode = parsed.data.mode
  if ('blueprintIds' in parsed.data) updates.blueprint_ids = parsed.data.blueprintIds
  if ('customActionIds' in parsed.data) updates.custom_action_ids = parsed.data.customActionIds

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No fields to update' }, { status: 400 })
  }

  const { error } = await supabase.from('agent_fleet_config').update(updates).eq('id', id)
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
  return NextResponse.json({ ok: true, reloadPending: !reload?.ok }, { status: reload?.ok ? 200 : 207 })
}

// DELETE /api/settings/agents/:id — soft-disable (is_active = false), never
// a hard delete (PRP 13): keeps run-bus/cron/canDelegateTo references intact.
// Refuses to disable the current default — same guard as un-setting one.
//
// `?hard=true` (agent-blueprint-hiring-flow PRP 02) is the one exception:
// discarding a hire that was never activated. Today's `DELETE` is a no-op
// on a draft (it's already is_active: false) that looks like success while
// leaving the row behind forever — a genuine hard-delete path is needed, but
// only one that is structurally incapable of reaching a real, previously-
// live agent. See isDiscardableDraft() for the predicate 02-review-screen.md
// specifies; this route adds one more belt-and-braces check beyond it (zero
// chat_sessions rows) because the specified predicate alone is not actually
// airtight — a real agent manually soft-deleted via this same route while it
// still carried blueprint_ids ends up in the identical
// (is_active=false, is_default=false, blueprint_ids non-empty) shape as a
// genuine draft, and the written predicate can't tell the two apart. That
// gap is real but the reachable UI path to `hard=true` only exists on PRP
// 02's own review screen, immediately after a hire — it is not exposed as a
// general "discard any disabled agent" action anywhere else.
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { id } = await params
  const supabase = createServiceClient()
  const hard = new URL(req.url).searchParams.get('hard') === 'true'

  if (hard) {
    const { data: row } = await supabase
      .from('agent_fleet_config')
      .select('is_default, is_active, blueprint_ids')
      .eq('id', id)
      .maybeSingle()
    const discardable = isDiscardableDraft({
      isActive: (row?.is_active as boolean | undefined) ?? false,
      isDefault: (row?.is_default as boolean | undefined) ?? false,
      blueprintIds: (row?.blueprint_ids as string[] | null | undefined) ?? null,
    })
    if (!discardable) {
      return NextResponse.json(
        { error: 'Solo se puede eliminar permanentemente un borrador de contratación nunca activado' },
        { status: 400 },
      )
    }
    const { count } = await supabase
      .from('chat_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('agent_id', id)
    if ((count ?? 0) > 0) {
      return NextResponse.json(
        { error: 'Este agente ya tiene sesiones de chat — no se puede eliminar permanentemente' },
        { status: 400 },
      )
    }
    const { error } = await supabase.from('agent_fleet_config').delete().eq('id', id)
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
    return NextResponse.json({ ok: true, reloadPending: !reload?.ok }, { status: reload?.ok ? 200 : 207 })
  }

  const { data: row } = await supabase.from('agent_fleet_config').select('is_default').eq('id', id).maybeSingle()
  if (row?.is_default) {
    return NextResponse.json({ error: 'No se puede deshabilitar el agente por defecto — asígnalo a otro primero' }, { status: 400 })
  }

  const { error } = await supabase.from('agent_fleet_config').update({ is_active: false }).eq('id', id)
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
  return NextResponse.json({ ok: true, reloadPending: !reload?.ok }, { status: reload?.ok ? 200 : 207 })
}
