import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

// GET /api/openclaw/skills-config — custom database-backed skills (PRP 01),
// read by the daemon (daemon/src/agent/skills-config.ts's fetchRemoteSkills)
// at boot and on reload/refresh. Bearer OPENCLAW_GATEWAY_TOKEN.
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  const expectedToken = process.env.OPENCLAW_GATEWAY_TOKEN
  if (!expectedToken) {
    return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 })
  }
  const token = authHeader?.replace('Bearer ', '')
  if (token !== expectedToken) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('daemon_skills')
    .select('id, name, description, category, tools, prompt')
    .eq('is_active', true)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const skills = (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description ?? undefined,
    category: row.category ?? undefined,
    tools: row.tools ?? [],
    prompt: row.prompt ?? '',
  }))

  return NextResponse.json({ skills })
}
