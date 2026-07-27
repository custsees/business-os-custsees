import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerSession } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import {
  BASE_CURRENCIES,
  FINANCE_MODES,
  MODULE_IDS,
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

  // Per-module validation. Kept here rather than in the zod schema because
  // each module owns the shape of its own knobs.
  if (moduleId === 'finances') {
    if (mode != null && !(FINANCE_MODES as readonly string[]).includes(mode)) {
      return NextResponse.json(
        { error: `Invalid mode for finances. Expected one of: ${FINANCE_MODES.join(', ')}` },
        { status: 400 },
      )
    }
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

  const states = await getModuleStates()
  return NextResponse.json({ module: states[moduleId] })
}
