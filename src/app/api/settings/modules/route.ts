import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerSession } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import {
  BASE_CURRENCIES,
  MODULE_IDS,
  MODULE_MODES,
  getModuleStates,
  invalidateModulesCache,
  type ModuleId,
} from '@/lib/modules'

// GET/PATCH /api/settings/modules — the Settings → Workspace "Módulos"
// section (family-finance epic, PRP 01). Owner-only: these settings reshape
// what the installation *is*, not what one surface contains.

const patchSchema = z.object({
  moduleId: z.enum(MODULE_IDS as [ModuleId, ...ModuleId[]]),
  enabled: z.boolean().optional(),
  mode: z.string().nullable().optional(),
  // Module-owned knobs, merged over whatever is stored (so setting `mode`
  // never silently drops `base_currency`). Validated per module below.
  settings: z.record(z.string(), z.unknown()).optional(),
})

export async function GET() {
  if (!(await isOwnerSession())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const states = await getModuleStates()
  return NextResponse.json({ modules: Object.values(states) })
}

export async function PATCH(req: NextRequest) {
  if (!(await isOwnerSession())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid body', details: parsed.error.issues }, { status: 400 })
  }
  const { moduleId, enabled, mode, settings } = parsed.data

  // Generic mode validation, driven by each module's own valid-modes list
  // (MODULE_MODES) rather than a hardcoded `moduleId === 'finances'` branch —
  // the autonomy-map epic (PRP 01) is the second module to register modes.
  const validModes = MODULE_MODES[moduleId]
  if (validModes && mode != null && !(validModes as readonly string[]).includes(mode)) {
    return NextResponse.json(
      { error: `Invalid mode for ${moduleId}. Expected one of: ${validModes.join(', ')}` },
      { status: 400 },
    )
  }

  // Knobs whose shape isn't just "one of a fixed list" still need their own
  // check. Finances is the only one today.
  if (moduleId === 'finances') {
    const base = settings?.base_currency
    if (base !== undefined && !(BASE_CURRENCIES as readonly string[]).includes(base as string)) {
      return NextResponse.json(
        { error: `Invalid base_currency. Expected one of: ${BASE_CURRENCIES.join(', ')}` },
        { status: 400 },
      )
    }
  }

  const current = (await getModuleStates())[moduleId]
  const supabase = createServiceClient()

  const { error } = await supabase
    .from('installation_modules')
    .upsert(
      {
        module_id: moduleId,
        enabled: enabled ?? current.enabled,
        mode: mode !== undefined ? mode : current.mode,
        // Merge, don't replace: a partial PATCH must not drop sibling knobs.
        settings: settings ? { ...current.settings, ...settings } : current.settings,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'module_id' },
    )

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Without this the change would take up to the 30s TTL to show up.
  invalidateModulesCache()

  // autonomy-family-mode PRP 06: a mode/enabled flip changes which fleet
  // rows GET /api/openclaw/agents-config returns. Trigger the same reload
  // the existing agent-mutation routes already use (settings/agents/route.ts)
  // so the daemon picks up the new fleet immediately instead of waiting out
  // AGENTS_CONFIG_REFRESH_MS (300s). Errors are swallowed the same way those
  // routes swallow them — a daemon that's offline must not fail this save.
  const modeChanged = moduleId === 'autonomy' && (enabled !== undefined || mode !== undefined)
  if (modeChanged) {
    await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => {})
  }

  const states = await getModuleStates()
  return NextResponse.json({ module: states[moduleId] })
}
