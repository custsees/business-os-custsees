# PRP 01: Grid core + Widgets skin integration

> **Epic:** Mission Control Custom Layout (`mc-custom-layout`)
> **Status:** Done (2026-08-15). `react-grid-layout` ^2.2.4 installed; it
> turned out to ship a v1-compatible `legacy` entry point but the package's
> OWN recommended modern API is hook-based (`useContainerWidth`,
> `ResponsiveGridLayout`) — used that instead of the `WidthProvider` HOC
> this PRP's own draft assumed, since the package's own docs call
> `WidthProvider` the thing this hook "replaces." `store.ts`,
> `GlanceGrid.tsx`, and the Widgets skin integration shipped as written.
> Real ground-truth finding baked into `WIDGETS_DEFAULT_LAYOUT`: reading the
> pre-existing CSS grid's own auto-placement rules (span values × 4-column
> auto-flow) gave exact x/y/w/h coordinates to reproduce, at all three
> breakpoints — not a guess. One disclosed, unavoidable trade-off: the old
> `.mc-grid` sized each row to its tallest content (CSS auto rows);
> react-grid-layout requires a fixed `rowHeight` per grid unit, so a tile
> with more list content than its current height allows now scrolls inside
> its own rounded frame (`overflow-y: auto` on `.mc-w`) rather than growing
> — "renders identically on first load" holds for position/proportions, not
> literal per-tile pixel height. Verified: `npx tsc --noEmit`, `npx vitest
> run` (874/874, incl. 13 new `store.test.ts` cases), `npm run i18n:lint`,
> `npm run build` all clean; confirmed via `.next/static/chunks` that
> `react-grid-layout`'s code lands in exactly one JS + one CSS chunk (not
> scattered into shared/other-route chunks), matching the source-level fact
> that `GlanceGrid` has exactly one importer (Widgets' `DayAtAGlance.tsx`).
> Not verified in this environment — the same standing gap as every PRP
> below: the actual drag/resize feel, hover states, and the restyled chrome
> in a real browser.
> **Dependencies:** none.
> **Branch:** `feat/mc-layout-core-widgets`, from current `main`.
> **Ships:** the `react-grid-layout` dependency, the shared persistence
> contract, a `<GlanceGrid>` wrapper component, and its first real
> integration — the Widgets skin, since it's already a uniform grid and
> what the owner's own screenshot was of.

---

## Goal

Build the seam every later PRP in this epic depends on: a skin-agnostic,
persisted, resizable/draggable grid wrapper, proven against one real skin
before PRP 02/03 each adapt it to a structurally different bento layout.

## Ground truth (verified 2026-08-16 — see epic README for the full survey)

- All three `DayAtAGlance.tsx` files independently render the same five
  sections from the same `lib/selectors.ts` functions; only the wrapping
  `Tile` component and its CSS differ per skin.
- Widgets' current grid: `.mc-grid { display: grid; grid-template-columns:
  repeat(4, 1fr); gap: 14px; }` with `.mc-w-lg` (2×2, `MomentumRings`),
  `.mc-w-md` (2×1), `.mc-w-sm` (1×1) — six widgets total: momentum,
  priorities, needsResponse, schedule, waitingOn, deadlines.
- `react-grid-layout` ^2.2.4: peer dep `react >= 16.3.0` (compatible with
  this app's React 19), own TypeScript types, MIT. Ships CSS at
  `react-grid-layout/css/styles.css` and `react-resizable/css/styles.css`
  (the resize-handle styles) — both need importing once.
- `useMissionControlSkin`/`useDemoMode`'s shared pattern for a
  no-server-value client preference: start at a default, self-correct from
  storage in a mount effect, matching the existing SSR-safety idiom this
  codebase already uses for exactly this class of problem.

## Detailed changes

### 1. Dependency

```
npm install react-grid-layout
npm install -D @types/react-grid-layout   # only if the package's own types (dist/index.d.ts) turn out incomplete — check first, don't add unconditionally
```

### 2. The persistence contract — `src/features/mission-control/layout/store.ts`

```ts
export type GlanceWidgetId = 'momentum' | 'priorities' | 'needsResponse' | 'schedule' | 'waitingOn' | 'deadlines'
export type GlanceBreakpoint = 'lg' | 'sm' | 'xs'  // matches react-grid-layout's Responsive breakpoints, tuned to this app's existing 980px/480px skin breakpoints, not RGL's own defaults

export interface GlanceLayoutItem { i: GlanceWidgetId; x: number; y: number; w: number; h: number }
export type GlanceLayout = Record<GlanceBreakpoint, GlanceLayoutItem[]>

// Namespaced separately from `business-os-mission-control` (the fixture
// task store) and `business-os-demo:*` (demo mode's own keys, epic
// hazard 4) — a layout preference is real user data, not demo data and not
// task content, and must not share either namespace.
export function mcLayoutKey(skin: MissionControlSkinId): string
  // → `business-os-mc-layout:${skin}`

export function readPersistedLayout(skin: MissionControlSkinId): GlanceLayout | null
export function writePersistedLayout(skin: MissionControlSkinId, layout: GlanceLayout): void
export function resetPersistedLayout(skin: MissionControlSkinId): void
```

Pure functions, `localStorage`-backed, unit-testable with a stubbed storage
(same pattern `src/lib/demo-mode.test.ts` already established for
`resetDemoSurface`).

### 3. `<GlanceGrid>` — `src/features/mission-control/layout/GlanceGrid.tsx`

```tsx
interface GlanceGridProps {
  skin: MissionControlSkinId
  defaultLayout: GlanceLayout
  widgets: Array<{ id: GlanceWidgetId; node: ReactNode }>
}
export function GlanceGrid({ skin, defaultLayout, widgets }: GlanceGridProps): JSX.Element
```

- Wraps `react-grid-layout`'s `Responsive` + `WidthProvider`. Dynamically
  imported (`next/dynamic(..., { ssr: false })`, epic hazard 6) so the
  library — and its width-measuring `ResizeObserver` — never runs
  server-side or ships in the bundle for any route other than
  `/mission-control`.
- On mount: `readPersistedLayout(skin) ?? defaultLayout`. `onLayoutChange`
  writes back via `writePersistedLayout`. Every widget in `widgets` must
  have a matching entry in both the persisted and default layouts — if a
  future PRP adds a widget id that an OLD persisted layout doesn't know
  about, `react-grid-layout` needs a sane fallback position for it (test
  this explicitly, don't assume).
- Breakpoints: `{ lg: 980, sm: 480, xs: 0 }` (via RGL's `breakpoints` prop),
  matching the app's own existing `@media` cutoffs (epic hazard 3) rather
  than RGL's stock breakpoint set.
- Renders nothing (or a skeleton) until mounted client-side — same
  SSR-safety idiom the shells already use for `now`.

### 4. Widgets skin integration

Replace `DayAtAGlance.tsx`'s hardcoded `.mc-grid` JSX with a call to
`<GlanceGrid skin="widgets" defaultLayout={WIDGETS_DEFAULT_LAYOUT} widgets={[...]} />`,
where each widget's `node` is the EXISTING `<Widget>`/`MomentumRings` JSX
this file already builds — a wiring change, not a rewrite of what each tile
renders. `WIDGETS_DEFAULT_LAYOUT` should reproduce today's arrangement
exactly (momentum lg 2×2, the rest at their current spans) so a first-ever
load looks unchanged until the owner actually drags something.

### 5. Styling the drag/resize chrome (epic hazard 1)

Restyle `react-grid-layout`'s default resize handle and drag affordance to
match Widgets' glass-panel language (`.mc-w`'s existing blur/border/shadow) —
a visible drag handle in the tile header (reusing `.mc-w-head`'s existing
layout) and a corner resize grip that doesn't look like an unstyled browser
default.

## Non-goals

- Paper and HUD are untouched — PRP 02/03.
- No "Reset layout" UI yet (the persistence function exists; PRP 04 wires
  the button).
- No keyboard-accessibility fallback yet — PRP 04.

## Acceptance

- `/mission-control` with the Widgets skin and demo on renders identically
  to before this PRP on first load (no persisted layout yet).
- Dragging/resizing a tile persists across a reload (verified by reading
  back `localStorage['business-os-mc-layout:widgets']`, since this
  environment cannot drive an actual pointer-drag interaction).
- `readPersistedLayout`/`writePersistedLayout`/`resetPersistedLayout` unit
  tests cover: empty storage, malformed JSON, a persisted layout missing a
  widget id `defaultLayout` has (graceful fallback for that one widget, not
  a thrown error).
- `react-grid-layout` does not appear in any other route's bundle (verified
  via `npm run build`'s own output / a bundle-analysis spot check).
- `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
  `npm run build` all clean.
- What this PRP could NOT verify in this environment, stated plainly rather
  than assumed: the actual drag/resize interaction, hover states, and
  visual restyle — no browser available here.
