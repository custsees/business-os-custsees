import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { createServiceClient } from '@/lib/supabase/service'
import { unknownFleetToolIds } from '@/lib/agent-fleet-validation'
import { publicMetadataStringSchema } from '@/lib/custom-actions/schema'

export async function GET() {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const supabase = createServiceClient()
  const { data: rows, error } = await supabase
    .from('daemon_skills')
    .select('id, name, description, category, tools, prompt, is_active, created_by, created_at, updated_at')
    .order('created_at', { ascending: true })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const skills = (rows ?? []).map((row) => ({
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
  }))

  return NextResponse.json({ skills })
}

const createSkillSchema = z.object({
  id: z.string().min(1).regex(/^[a-z0-9-]+$/, 'usa minúsculas, números y guiones'),
  name: publicMetadataStringSchema.max(120),
  description: publicMetadataStringSchema.optional(),
  category: publicMetadataStringSchema.max(120).optional(),
  tools: z.array(z.string()).default([]),
  prompt: z.string().max(20000).default('').refine((value) => !/https:\/\/(?:hooks\.slack\.com\/services\/|(?:discord(?:app)?\.com)\/api\/webhooks\/|hooks\.zapier\.com\/hooks\/catch\/|hook\.(?:us\d+\.)?make\.com\/)/i.test(value), 'recognized_connection_secret'),
})

export async function POST(request: Request) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const parsed = createSkillSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.some((issue) => issue.message === 'recognized_connection_secret') ? 'recognized_connection_secret' : parsed.error.issues.map((i) => i.message).join('; ') }, { status: 400 })
  }

  const badTools = await unknownFleetToolIds(parsed.data.tools)
  if (badTools.length > 0) {
    return NextResponse.json({ error: `tools desconocidas: ${badTools.join(', ')}` }, { status: 400 })
  }

  const supabase = createServiceClient()
  const { error } = await supabase.from('daemon_skills').insert({
    id: parsed.data.id,
    name: parsed.data.name,
    description: parsed.data.description ?? null,
    category: parsed.data.category ?? null,
    tools: parsed.data.tools,
    prompt: parsed.data.prompt,
    is_active: true,
  })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  const reload = await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
  return NextResponse.json({ ok: true, reloadPending: !reload?.ok }, { status: reload?.ok ? 201 : 207 })
}
