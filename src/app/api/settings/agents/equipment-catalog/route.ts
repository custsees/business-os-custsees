import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { getEquipmentCatalog } from '@/lib/mcp-connections/repository'

export const runtime = 'nodejs'

// GET /api/settings/agents/equipment-catalog — agent-mcp-equipment PRP 03.
// The *create* form's equipment picker has no agent id to key
// GET .../[id]/equipment on (the row doesn't exist until submit) — same
// connection projection, always isGranted: false, exactly what a
// not-yet-created agent's equipment looks like.
export async function GET() {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const supabase = createServiceClient()
  const connections = await getEquipmentCatalog(supabase)
  return NextResponse.json({ connections })
}
