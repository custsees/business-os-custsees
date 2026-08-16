import type { MissionControlSkinId } from '../skins/registry'

/**
 * Persisted custom layout for Mission Control's Day-at-a-Glance grid
 * (mc-custom-layout epic, PRP 01) — one arrangement per skin, per RGL
 * breakpoint, written as the owner drags/resizes tiles.
 *
 * Deliberately its own `business-os-mc-layout:<skin>` localStorage
 * namespace — distinct from `business-os-mc-skin` (the skin choice itself,
 * a cookie, `skins/registry.ts`) and `business-os-demo:*` (demo mode's own
 * keys, `lib/demo-mode.ts`): a layout preference is real user data, not
 * demo content and not the skin axis, and must not share either namespace.
 */
export type GlanceWidgetId = 'momentum' | 'priorities' | 'needsResponse' | 'schedule' | 'waitingOn' | 'deadlines'

/** Matches react-grid-layout's `Responsive` breakpoint names, tuned to
 * this app's own existing skin breakpoints (980px/480px — see
 * `GlanceGrid.tsx`'s `BREAKPOINTS`) rather than the library's stock set. */
export type GlanceBreakpoint = 'lg' | 'sm' | 'xs'

export interface GlanceLayoutItem {
  i: GlanceWidgetId
  x: number
  y: number
  w: number
  h: number
}

export type GlanceLayout = Record<GlanceBreakpoint, GlanceLayoutItem[]>

const BREAKPOINT_IDS: readonly GlanceBreakpoint[] = ['lg', 'sm', 'xs']

export function mcLayoutKey(skin: MissionControlSkinId): string {
  return `business-os-mc-layout:${skin}`
}

function isGlanceLayoutItem(value: unknown): value is GlanceLayoutItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.i === 'string' &&
    typeof item.x === 'number' &&
    typeof item.y === 'number' &&
    typeof item.w === 'number' &&
    typeof item.h === 'number'
  )
}

function isGlanceLayout(value: unknown): value is GlanceLayout {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return BREAKPOINT_IDS.every((bp) => Array.isArray(record[bp]) && (record[bp] as unknown[]).every(isGlanceLayoutItem))
}

/** Reads back a skin's saved layout. `null` for empty storage, malformed
 * JSON, or a shape that doesn't match `GlanceLayout` — every caller treats
 * `null` as "fall back to the default," never as an error. */
export function readPersistedLayout(skin: MissionControlSkinId): GlanceLayout | null {
  if (typeof window === 'undefined') return null
  const raw = window.localStorage.getItem(mcLayoutKey(skin))
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  return isGlanceLayout(parsed) ? parsed : null
}

export function writePersistedLayout(skin: MissionControlSkinId, layout: GlanceLayout): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(mcLayoutKey(skin), JSON.stringify(layout))
}

export function resetPersistedLayout(skin: MissionControlSkinId): void {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(mcLayoutKey(skin))
}

/** Fills in any widget id `defaultLayout` knows about that `persisted`
 * doesn't — the case where a widget shipped after the owner already
 * customized their layout. Missing items are appended in the default's own
 * order; react-grid-layout's vertical compactor settles their final
 * position rather than this function guessing one. Extra ids in
 * `persisted` that `defaultLayout` no longer has are left alone here —
 * `GlanceGrid` filters those against the live widget set at render time. */
export function reconcileLayout(persisted: GlanceLayout, defaultLayout: GlanceLayout): GlanceLayout {
  const result = {} as GlanceLayout
  for (const bp of BREAKPOINT_IDS) {
    const knownIds = new Set(persisted[bp].map((item) => item.i))
    const missing = defaultLayout[bp].filter((item) => !knownIds.has(item.i))
    result[bp] = [...persisted[bp], ...missing]
  }
  return result
}
