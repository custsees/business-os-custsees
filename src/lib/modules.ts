/**
 * Per-installation module configuration (family-finance epic, PRP 01).
 *
 * A second, ORTHOGONAL axis to role gating (`src/lib/permissions.ts`):
 *   - roles answer "may this user see it"
 *   - modules answer "is this surface part of this installation at all"
 *
 * Backed by `installation_modules`. An absent row means enabled + default
 * mode, so an installation that never touches Settings behaves exactly as it
 * did before this table existed.
 *
 * Cache idiom mirrors `src/lib/calendar/config.ts` (30s in-process cache with
 * explicit invalidation from the write route), so a Settings change lands
 * immediately instead of waiting out the TTL.
 */
import { createServiceClient } from '@/lib/supabase/service'

/** Modules that have opted into gating. Extend as others adopt it. */
export type ModuleId = 'finances' | 'autonomy' | 'guide'

/** Currencies aggregates can be computed in (matches the finance schema's CHECK). */
export const BASE_CURRENCIES = ['MXN', 'USD', 'EUR'] as const
export type BaseCurrency = (typeof BASE_CURRENCIES)[number]

export const FINANCE_MODES = ['family', 'business'] as const
export type FinanceMode = (typeof FINANCE_MODES)[number]

/**
 * Autonomy-map epic: the AI job-to-be-done board (PRP 01), extended to a
 * second full catalog by the autonomy-family-mode epic. Both values are
 * fully built: `business` (7 departments, 165 jobs) and `family` (7
 * departments, 84 jobs) are each a real `catalog.*.json` + `copy.*.*.json`
 * pair resolved by `buildCatalog(mode)`
 * (`src/features/autonomy/data/index.ts`). This one value governs three
 * things, not just which board renders:
 *   - the catalog `/autonomia` shows (`CatalogProvider`)
 *   - which catalog's rows `autonomy_job_state`/`_events` read and write
 *     (the `catalog` column, autonomy-family-mode PRP 05)
 *   - which `agent_fleet_config` rows and `crons.json` jobs are active on
 *     the daemon (the nullable `mode` column/field, PRP 06 — `NULL` runs in
 *     every mode)
 * Documented in full in docs/AUTONOMY-MAP.md.
 */
export const AUTONOMY_MODES = ['business', 'family'] as const
export type AutonomyMode = (typeof AUTONOMY_MODES)[number]

export interface ModuleState {
  moduleId: ModuleId
  enabled: boolean
  mode: string | null
  settings: Record<string, unknown>
}

/** What a module looks like when it has no row: on, with its defaults. */
const DEFAULTS: Record<ModuleId, Omit<ModuleState, 'moduleId'>> = {
  finances: { enabled: true, mode: 'family', settings: {} },
  // OFF by default: this is a business module (autonomy-map epic). A family
  // installation — and every fresh clone — must be byte-for-byte unaffected
  // until an owner opts in from Settings. Contrast with finances above,
  // whose absent-row default is enabled because it's a household surface.
  autonomy: { enabled: false, mode: 'business', settings: {} },
  // Guided tour + concept hub (guided-tour epic, PRP 01). ON by default,
  // unlike `autonomy`: this is a newcomer aid for white-label installations,
  // and the installation that most needs it is precisely the one nobody has
  // configured yet. A client who doesn't want tours turns it off; the
  // opposite default would mean the feature never appears for its own
  // audience. `autoStart` (PRP 04) is separate from `enabled`: an
  // installation can keep /guide available as a reference while never
  // proactively offering it to a new user.
  guide: { enabled: true, mode: null, settings: { autoStart: true } },
}

export const MODULE_IDS = Object.keys(DEFAULTS) as ModuleId[]

/**
 * Per-module valid `mode` values, for routes/components that need to
 * validate or render a mode select without hardcoding a module name
 * (`ModulesSection.tsx` used to special-case `moduleId === 'finances'`).
 */
export const MODULE_MODES: Partial<Record<ModuleId, readonly string[]>> = {
  finances: FINANCE_MODES,
  autonomy: AUTONOMY_MODES,
}

const CACHE_TTL_MS = 30_000
let cache: { data: Record<ModuleId, ModuleState>; expires: number } | null = null

/** Called from the Settings write route so a just-changed module is visible immediately. */
export function invalidateModulesCache(): void {
  cache = null
}

function defaultsFor(moduleId: ModuleId): ModuleState {
  return { moduleId, ...DEFAULTS[moduleId] }
}

/**
 * Every known module's state, defaults filled in for modules with no row.
 * A read failure degrades to defaults (everything enabled) rather than
 * hiding surfaces — a transient DB blip should not make the app look broken.
 */
export async function getModuleStates(): Promise<Record<ModuleId, ModuleState>> {
  if (cache && cache.expires > Date.now()) return cache.data

  const resolved = Object.fromEntries(
    MODULE_IDS.map((id) => [id, defaultsFor(id)]),
  ) as Record<ModuleId, ModuleState>

  const service = createServiceClient()
  const { data, error } = await service
    .from('installation_modules')
    .select('module_id, enabled, mode, settings')

  if (!error && data) {
    for (const row of data) {
      const id = row.module_id as ModuleId
      if (!MODULE_IDS.includes(id)) continue // a row for a module this build doesn't know about
      resolved[id] = {
        moduleId: id,
        enabled: row.enabled as boolean,
        mode: (row.mode as string | null) ?? DEFAULTS[id].mode,
        settings: (row.settings as Record<string, unknown> | null) ?? {},
      }
    }
  }

  cache = { data: resolved, expires: Date.now() + CACHE_TTL_MS }
  return resolved
}

export async function getModuleState(moduleId: ModuleId): Promise<ModuleState> {
  return (await getModuleStates())[moduleId]
}

/** Thrown by `requireModule`; callers turn it into a 404. */
export class ModuleDisabledError extends Error {
  constructor(public readonly moduleId: ModuleId) {
    super(`Module "${moduleId}" is disabled for this installation`)
    this.name = 'ModuleDisabledError'
  }
}

/**
 * Guard for API routes. Throws `ModuleDisabledError` when the module is off —
 * route handlers translate that into a 404 (not a 403: a disabled module
 * should look absent, not forbidden).
 */
export async function requireModule(moduleId: ModuleId): Promise<ModuleState> {
  const state = await getModuleState(moduleId)
  if (!state.enabled) throw new ModuleDisabledError(moduleId)
  return state
}

/**
 * The currency finance aggregates are COMPUTED in — not a display preference.
 *
 * Defaults to USD when the installation has no `base_currency` set. This used
 * to fall back to MXN, and that fallback bit a real installation: every account
 * and every imported movement was USD, `installation_modules` had no row at
 * all, and so the whole surface silently multiplied by the USD→MXN rate — 3,508
 * dollars of income rendered as `MX$61,223`, correct arithmetic under a base
 * nobody chose. An unset base has to fail toward the currency the money is
 * actually denominated in, not toward whichever one shipped first.
 */
export const DEFAULT_BASE_CURRENCY: BaseCurrency = 'USD'

export async function getFinanceBaseCurrency(): Promise<BaseCurrency> {
  const { settings } = await getModuleState('finances')
  const value = settings.base_currency
  return isBaseCurrency(value) ? value : DEFAULT_BASE_CURRENCY
}

export function isBaseCurrency(value: unknown): value is BaseCurrency {
  return typeof value === 'string' && (BASE_CURRENCIES as readonly string[]).includes(value)
}

export function isFinanceMode(value: unknown): value is FinanceMode {
  return typeof value === 'string' && (FINANCE_MODES as readonly string[]).includes(value)
}

export function isAutonomyMode(value: unknown): value is AutonomyMode {
  return typeof value === 'string' && (AUTONOMY_MODES as readonly string[]).includes(value)
}

/**
 * Whether a brand-new user is offered the intro tour unprompted (guided-tour
 * epic, PRP 04). Separate from the module's `enabled`: an installation can
 * keep /guide available as a reference while never interrupting anyone.
 * `!== false` rather than `=== true`: an installation whose row predates
 * this field must not silently lose the behavior.
 */
export async function getGuideAutoStart(): Promise<boolean> {
  const { settings } = await getModuleState('guide')
  return settings.autoStart !== false
}
