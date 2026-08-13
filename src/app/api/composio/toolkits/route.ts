import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { getModuleState, isAutonomyMode } from '@/lib/modules'
import { listToolkits } from '@/lib/composio/catalog'
import { listConnectionsBySlug } from '@/lib/mcp-connections/repository'

// GET /api/composio/toolkits — the app catalog (PRP 01, mcp-app-connections
// epic). Owner/admin only, matching every other Capabilities-configuration
// route. With no COMPOSIO_API_KEY set, returns `{configured: false, ...}` —
// a 200, not an error, per the epic's "absent key ⇒ absent feature" rule.
export async function GET() {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const autonomy = await getModuleState('autonomy')
  const installationMode = isAutonomyMode(autonomy.mode) ? autonomy.mode : null

  const catalog = await listToolkits(installationMode)
  if (!catalog.configured) {
    return NextResponse.json(catalog)
  }

  const supabase = createServiceClient()
  const connectionsBySlug = await listConnectionsBySlug(supabase)

  return NextResponse.json({
    ...catalog,
    toolkits: catalog.toolkits.map((toolkit) => ({
      ...toolkit,
      connection: connectionsBySlug.get(toolkit.slug) ?? null,
    })),
  })
}
