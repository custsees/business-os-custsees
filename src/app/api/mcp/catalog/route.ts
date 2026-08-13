import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { getModuleState, isAutonomyMode } from '@/lib/modules'
import { listToolkits } from '@/lib/composio/catalog'
import { listConnectionsBySlug } from '@/lib/mcp-connections/repository'
import '@/lib/mcp-connections/providers'

// GET /api/mcp/catalog — the provider-neutral catalog entrypoint
// (dapta-mcp-integration PRP 01). With exactly one provider today, this
// deliberately mirrors GET /api/composio/toolkits' own glue (mode resolution
// + listToolkits + listConnectionsBySlug) rather than routing through it —
// PRP 01's own instruction is that the existing route "may keep [its] URL"
// and "the screen may look the same" while the data model stops requiring
// that outcome. A second provider (Dapta, PRP 02) adds its own entries here
// via the provider registry without this route's shape changing again.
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
