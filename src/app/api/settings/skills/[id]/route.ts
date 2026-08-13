import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { createServiceClient } from '@/lib/supabase/service'
import { unknownFleetToolIds } from '@/lib/agent-fleet-validation'
import { publicMetadataStringSchema } from '@/lib/custom-actions/schema'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { id } = await params
  const supabase = createServiceClient()
  const { data: row, error } = await supabase
    .from('daemon_skills')
    .select('id, name, description, category, tools, prompt, is_active, created_by, created_at, updated_at')
    .eq('id', id)
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  if (!row) {
    return NextResponse.json({ error: 'Skill not found' }, { status: 444 })
  }

  return NextResponse.json({
    skill: {
      id: row.id as string,
      name: row.name as string,
      description: (row.description as string | null) ?? undefined,
      category: (row.category as string | null) ?? undefined,
      tools: (row.tools as string[] | null) ?? [],
      prompt: (row.prompt as string | null) ?? '',
      isActive: row.is_active as boolean,
      createdBy: (row.created_by as string | null) ?? null,
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    },
  })
}

const patchSkillSchema = z.object({
  name: publicMetadataStringSchema.max(120).optional(),
  description: publicMetadataStringSchema.optional(),
  category: publicMetadataStringSchema.max(120).optional(),
  tools: z.array(z.string()).optional(),
  prompt: z.string().max(20000).optional().refine((value) => value === undefined || !/https:\/\/(?:hooks\.slack\.com\/services\/|(?:discord(?:app)?\.com)\/api\/webhooks\/|hooks\.zapier\.com\/hooks\/catch\/|hook\.(?:us\d+\.)?make\.com\/)/i.test(value), 'recognized_connection_secret'),
  isActive: z.boolean().optional(),
})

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
  const parsed = patchSkillSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.some((issue) => issue.message === 'recognized_connection_secret') ? 'recognized_connection_secret' : parsed.error.issues.map((i) => i.message).join('; ') }, { status: 400 })
  }

  if ('tools' in parsed.data && parsed.data.tools) {
    const badTools = await unknownFleetToolIds(parsed.data.tools)
    if (badTools.length > 0) {
      return NextResponse.json({ error: `tools desconocidas: ${badTools.join(', ')}` }, { status: 400 })
    }
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  }
  if (parsed.data.name !== undefined) updates.name = parsed.data.name
  if (parsed.data.description !== undefined) updates.description = parsed.data.description
  if (parsed.data.category !== undefined) updates.category = parsed.data.category
  if ('tools' in parsed.data) updates.tools = parsed.data.tools
  if (parsed.data.prompt !== undefined) updates.prompt = parsed.data.prompt
  if (parsed.data.isActive !== undefined) updates.is_active = parsed.data.isActive

  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('daemon_skills')
    .update(updates)
    .eq('id', id)
    .select('id')
    .maybeSingle()
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  if (!data) {
    return NextResponse.json({ error: 'Skill not found' }, { status: 404 })
  }

  const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
  return NextResponse.json({ ok: true, reloadPending: !reload?.ok }, { status: reload?.ok ? 200 : 207 })
}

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
    // Check if skill is equipped by any active agent
    const { data: agents } = await supabase
      .from('agent_fleet_config')
      .select('id, skills')
      .eq('is_active', true)

    const equippedCount = (agents ?? []).filter((agent) =>
      Array.isArray(agent.skills) && agent.skills.includes(id)
    ).length

    if (equippedCount > 0) {
      return NextResponse.json(
        { error: `No se puede eliminar permanentemente una habilidad equipada por ${equippedCount} agente(s) activo(s)` },
        { status: 400 },
      )
    }

    const { error } = await supabase.from('daemon_skills').delete().eq('id', id)
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
    return NextResponse.json({ ok: true, reloadPending: !reload?.ok }, { status: reload?.ok ? 200 : 207 })
  }

  const { error } = await supabase.from('daemon_skills').update({ is_active: false, updated_at: new Date().toISOString() }).eq('id', id)
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
  return NextResponse.json({ ok: true, reloadPending: !reload?.ok }, { status: reload?.ok ? 200 : 207 })
}
