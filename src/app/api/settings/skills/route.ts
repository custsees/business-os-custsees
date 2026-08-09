import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { createServiceClient } from '@/lib/supabase/service'
import { fetchToolAllowlist, unknownTools } from '@/lib/agent-fleet-validation'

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
  name: z.string().min(1),
  description: z.string().optional(),
  category: z.string().optional(),
  tools: z.array(z.string()).default([]),
  prompt: z.string().default(''),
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
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join('; ') }, { status: 400 })
  }

  const allowlist = await fetchToolAllowlist()
  const badTools = unknownTools(parsed.data.tools, allowlist)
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

  await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => {})
  return NextResponse.json({ ok: true }, { status: 201 })
}
