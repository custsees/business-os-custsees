# PRP 01: Demo mode core

> **Epic:** Demo Mode (`demo-mode`)
> **Status:** Not started.
> **Dependencies:** none. **Every other PRP in this epic depends on this one.**
> **Branch:** `feat/demo-mode-core`, from current `main`.
> **Ships:** the switch and its contract end to end — cookie, hook, registry,
> Settings UI, shared badge, reset contract — with **zero surface behavior
> changes**. Flipping it on after this PRP does nothing visible anywhere.

---

## Goal

Build and prove the seam before any dataset exists. When this lands, Settings
has a working Demo switch, the cookie round-trips, and any surface can opt in
with one hook call. Mission Control and Deck still behave exactly as they do
today.

## Ground truth (verified 2026-08-15)

- `src/features/mission-control/skins/registry.ts` is the established cookie
  pattern: an id type, an `isX()` guard, a `resolveX()` normalizer, and a
  `MC_SKIN_COOKIE = 'business-os-mc-skin'` constant. Its test
  (`registry.test.ts`, 5 cases) is written generically enough that flipping the
  default needed no test edit. **Model this PRP on it.**
- `src/features/mission-control/hooks/useMissionControlSkin.ts` is the
  dual-mode hook precedent: given a server-resolved `initialSkin` it trusts it
  outright; given nothing it starts at the default and self-corrects from
  `document.cookie` in a mount effect. `setSkin` writes the cookie and calls
  `router.refresh()`.
- `src/shared/components/MissionControlSkinToggle.tsx` and `PaletteToggle.tsx`
  are the two Settings-control precedents; `src/app/(main)/settings/page.tsx`
  renders them as titled sections with a lucide icon.
- `src/features/deck/components/DeckShell.tsx` already renders a demo badge
  (`deck-chip deck-chip-demo`) driven by `deck.demoBadge` / `demoHint`. Its
  visual treatment is the starting point for the shared badge, but the copy
  keys move to a shared namespace.
- `src/shared/stores/` holds five zustand stores; only
  `mission-control-store.ts` (feature-local) and `draw-store.ts` use `persist`.
- `npm run i18n:lint` enforces `useTranslations()` for UI strings, with an
  allowlist that does **not** cover Settings.

## Detailed changes

### 1. The contract — `src/lib/demo-mode.ts`

Framework-agnostic, importable from both server and client:

```ts
export const DEMO_MODE_COOKIE = 'business-os-demo'

/** Every surface that participates. Adding one here is how a later PRP
 *  opts in — nothing else in this file changes. */
export type DemoSurfaceId =
  | 'mission-control' | 'deck' | 'board' | 'calendar'
  | 'finanzas' | 'cerebro' | 'autonomia' | 'chat'

export const DEMO_SURFACES: readonly DemoSurfaceId[] = [...]

/** Absent cookie ⇒ off. The default is the absence of state, never a
 *  stored '0' (epic decision 2). */
export function resolveDemoMode(raw: string | undefined | null): boolean

/** localStorage key for a surface's demo-local edits (hazard 3). One
 *  scheme, defined once, so no PRP invents its own. */
export function demoStoreKey(surface: DemoSurfaceId): string
  // → `business-os-demo:${surface}`
```

Unit-test all three (`src/lib/demo-mode.test.ts`): absent/`'0'`/`'1'`/garbage
resolve correctly; every `DemoSurfaceId` produces a distinct key; no key
collides with `business-os-mission-control` or `business-os-mc-skin`.

### 2. The hook — `src/shared/hooks/useDemoMode.ts`

```ts
export function useDemoMode(): { demo: boolean; setDemo: (on: boolean) => void }
```

Mirrors `useMissionControlSkin`'s no-argument mode: start `false`, self-correct
from `document.cookie` in a mount effect, so nothing hydration-mismatches.
`setDemo` writes the cookie (`SameSite=Lax`, 1-year max-age, no `httpOnly`) and
calls `router.refresh()`.

**Do not** add a server-side reader in this PRP. No server component branches
on demo mode yet, and per the epic's interception rule none ever should. If a
later PRP genuinely needs one, that PRP argues for it.

### 3. Settings switch — `src/shared/components/DemoModeToggle.tsx`

Modeled on `MissionControlSkinToggle.tsx`. A single on/off control, not a
multi-option picker. Copy must state plainly what it does and what it does
*not* do — specifically that demo data is browser-only and the agent never
sees it. Rendered from `src/app/(main)/settings/page.tsx` as a new section
after Mission Control style, with a lucide icon (`FlaskConical` or `Sparkles`;
neither is currently imported there).

New keys under `settings.demoMode.*`: `title`, `subtitle`, `enable`,
`enabledHint`, `agentNotice`. Genuinely bilingual — these are chrome, not
dataset content.

### 4. Shared badge — `src/shared/components/DemoBadge.tsx`

The load-bearing disclosure (epic: "the badge stops being decorative"). Renders
`null` when demo is off. Two sizes: an inline chip for page headers and a
stronger block treatment PRP 06 will use for Finanzas.

Reuses the Deck's existing visual language but moves the copy to
`common.demo.*` (`badge`, `hint`). PRP 03 deletes `deck.demoToggle` and
repoints `deck.demoBadge`/`demoHint` at the shared keys.

### 5. The reset contract (hazard 9)

Define it here, in `src/lib/demo-mode.ts`, so eight surfaces can't drift:

- A surface's demo-local edits live at `demoStoreKey(surface)`.
- Turning demo **off** does not clear them — flipping back on restores what
  you had, matching how Mission Control's Refresh/Reset already behaves.
- A single `resetDemoSurface(surface)` helper clears one key;
  `resetAllDemoSurfaces()` clears every key in `DEMO_SURFACES`. Settings gets
  a "reset demo data" affordance next to the switch, visible only while demo
  is on.
- Both helpers are pure localStorage operations. Unit-test them with a stubbed
  storage.

## Non-goals

- No surface reads `useDemoMode()` yet. Mission Control's fixtures still load
  unconditionally; the Deck's `?mock=1` still exists and its own chip still
  works. PRP 02 and 03 change that.
- No datasets.
- No migration. Nothing about demo mode touches Supabase, now or in any later
  PRP of this epic.

## Acceptance

- Toggling the Settings switch sets/clears `business-os-demo`, and the state
  survives a hard reload.
- With demo on, **nothing anywhere in the app looks different** — verified by
  visiting Mission Control, Deck, Board, Calendar and Finanzas with the switch
  both ways.
- `DemoBadge` renders `null` when off and a chip when on (unit test, not just
  by eye).
- `src/lib/demo-mode.test.ts` covers resolution, key generation, key-collision
  freedom, and both reset helpers.
- `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
  `npm run build` all clean.
- The three existing Mission Control suites and `registry.test.ts` pass
  **unchanged** — this PRP touches none of their inputs.
