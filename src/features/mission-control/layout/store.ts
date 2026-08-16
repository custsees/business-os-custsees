import { moveElement, cloneLayout, verticalCompactor } from 'react-grid-layout'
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

export type GlanceMoveDirection = 'up' | 'down' | 'left' | 'right'
export type GlanceResizeDirection = 'grow' | 'shrink'

/** Keyboard-operable fallback for one widget's position (mc-custom-layout
 * epic, PRP 04's accessibility pass) — react-grid-layout's own drag is
 * pointer-only (verified against react-draggable's source: no keydown
 * handler, no ARIA attribute anywhere in it). Uses the SAME collision-
 * resolving primitive (`moveElement`) react-grid-layout's own mouse drag
 * calls internally, so a keyboard nudge settles exactly where a drag to
 * the same spot would — not a simplified approximation of it. A no-op
 * (returns `items` unchanged) if `id` isn't present.
 */
export function moveWidgetInLayout(items: GlanceLayoutItem[], id: GlanceWidgetId, direction: GlanceMoveDirection, cols: number): GlanceLayoutItem[] {
  const cloned = cloneLayout(items) as GlanceLayoutItem[]
  const item = cloned.find((it) => it.i === id)
  if (!item) return items
  let { x, y } = item
  if (direction === 'up') y = Math.max(0, y - 1)
  if (direction === 'down') y = y + 1
  if (direction === 'left') x = Math.max(0, x - 1)
  if (direction === 'right') x = Math.min(cols - item.w, x + 1)
  const moved = moveElement(cloned, item, x, y, true, false, 'vertical', cols) as GlanceLayoutItem[]
  return verticalCompactor.compact(moved, cols) as GlanceLayoutItem[]
}

/** Keyboard-operable fallback for one widget's size — same accessibility
 * gap and rationale as `moveWidgetInLayout`. Grows/shrinks both dimensions
 * together by one grid unit (clamped to `[1, cols - x]` for width, `[1,
 * ∞)` for height), then re-runs the same vertical compactor react-grid-
 * layout's own mouse resize triggers on stop, so the result never leaves
 * an overlap the mouse path wouldn't also resolve. A no-op if `id` isn't
 * present. */
export function resizeWidgetInLayout(items: GlanceLayoutItem[], id: GlanceWidgetId, direction: GlanceResizeDirection, cols: number): GlanceLayoutItem[] {
  const cloned = cloneLayout(items) as GlanceLayoutItem[]
  const idx = cloned.findIndex((it) => it.i === id)
  if (idx === -1) return items
  const item = cloned[idx]
  let { w, h } = item
  if (direction === 'grow') {
    w = Math.min(cols - item.x, w + 1)
    h = h + 1
  } else {
    w = Math.max(1, w - 1)
    h = Math.max(1, h - 1)
  }
  cloned[idx] = { ...item, w, h }
  return verticalCompactor.compact(cloned, cols) as GlanceLayoutItem[]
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
