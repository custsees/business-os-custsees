/**
 * Demo Mode's contract (demo-mode epic, PRP 01) — one switch, off by
 * default, that lets every participating surface swap its real data for a
 * fictional, deterministic dataset.
 *
 * Deliberately a COOKIE, not localStorage, mirroring
 * `mission-control/skins/registry.ts`'s own reasoning: Mission Control's
 * `page.tsx` is a server component that must render its correct empty/demo
 * state on first paint, so the value has to be readable server-side too.
 *
 * The one rule every PRP in this epic exists to uphold: demo data is
 * constructed in the BROWSER, never on the server. This file is imported by
 * client hooks and Settings only — no API route may import it to branch a
 * response, and no server component may use it to alter what it renders.
 * (Settings picks up the cookie the same client-only way
 * `useMissionControlSkin()`'s no-argument mode already does — see
 * `useDemoMode.ts`.) That is what makes demo mode impossible for an agent to
 * ever receive: no server code path can produce it.
 */
export const DEMO_MODE_COOKIE = 'business-os-demo'

/** Every surface that participates in demo mode. Adding one here — and
 * nowhere else in this file — is how a later PRP opts a surface in. */
export type DemoSurfaceId =
  | 'mission-control'
  | 'deck'
  | 'board'
  | 'calendar'
  | 'finanzas'
  | 'cerebro'
  | 'autonomia'
  | 'chat'

export const DEMO_SURFACES: readonly DemoSurfaceId[] = [
  'mission-control',
  'deck',
  'board',
  'calendar',
  'finanzas',
  'cerebro',
  'autonomia',
  'chat',
]

/** Absent cookie (or anything other than the literal '1') resolves to OFF.
 * The default is the absence of state, never a stored '0' — epic decision 2. */
export function resolveDemoMode(raw: string | undefined | null): boolean {
  return raw === '1'
}

/** localStorage key for a surface's demo-local edits (epic hazard 3): one
 * naming scheme, defined once, so no PRP invents its own and nothing
 * collides with `business-os-mission-control` or `business-os-mc-skin`. */
export function demoStoreKey(surface: DemoSurfaceId): string {
  return `business-os-demo:${surface}`
}

/** Clears one surface's demo-local edits, restoring it to the pristine
 * dataset next time demo mode reads it. A no-op outside the browser. */
export function resetDemoSurface(surface: DemoSurfaceId): void {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(demoStoreKey(surface))
}

/** Clears every surface's demo-local edits in one call — the "reset demo
 * data" affordance in Settings. */
export function resetAllDemoSurfaces(): void {
  for (const surface of DEMO_SURFACES) resetDemoSurface(surface)
}
