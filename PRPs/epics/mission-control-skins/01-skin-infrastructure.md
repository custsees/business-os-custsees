# PRP 01: Skin infrastructure

> **Epic:** Mission Control Skins (`mission-control-skins`)
> **Status:** Not started.
> **Dependencies:** none
> **Branch:** `feat/mc-skin-infrastructure`, from current `main`.
> **Ships:** the skin axis end to end — id type, registry, cookie persistence,
> server-side resolution, per-skin dynamic import — with today's components
> relocated into `skins/hud/` as a pure move. **The page renders identically to
> today.** No Settings UI (nothing to pick yet), no restyling.

---

## Goal

Build and prove the seam before any pixels move. When this PRP lands,
`/mission-control` looks and behaves exactly as it does now, but the tree it
renders is selected by a cookie the server reads, and adding a second skin is a
matter of dropping a folder in and registering it.

## Ground truth (verified 2026-08-15)

- `src/app/(main)/mission-control/page.tsx` is a **server component** — no
  `'use client'`, and it exports `metadata`. `cookies()` is therefore available
  to it. It currently renders `<MissionControlShell />` imported from the
  feature barrel.
- The feature already separates presentation from logic:
  - `components/` — 9 `'use client'` files (`MissionControlShell`,
    `DayAtAGlance`, `TaskBoard`, `TaskCard`, `TaskDetailPanel`, `NewTaskForm`,
    `RefreshResetControls`, `SourceFilterChips`, `RealBoardTasks`).
  - `lib/` — `selectors.ts`, `merge.ts`, `board-handoff.ts`,
    `resolve-source.ts`, plus three `.test.ts` suites.
  - `stores/mission-control-store.ts`, `hooks/`, `types/`, `data/`.
  This split is what makes decision 1 affordable; PRP 01 must not disturb it.
- `stores/mission-control-store.ts` persists to `business-os-mission-control`
  via zustand `persist`, with a `hasHydrated` flag set from
  `onRehydrateStorage`. The shell gates `workingTasks` on it.
- Role gating is central in `RouteGuard.tsx` via `src/lib/permissions.ts`
  (`'/mission-control': ['owner','admin']`). Nothing per-page. Unchanged here.
- `src/shared/contexts/theme-context.tsx` owns theme + palette, both in
  `localStorage`, both applied by the blocking `themeInitScript` in
  `src/app/layout.tsx` (lines 38–62). **This PRP does not touch either file** —
  see Hazard 2: the skin is a cookie, deliberately.
- No CSS modules anywhere in the repo. The one precedent for a feature-local
  stylesheet is `src/features/chat/components/hljs-override.css`.
- `Modal.tsx` (`src/shared/components/`) portals to `document.body`.

## Detailed changes

### 1. Skin identity — `src/features/mission-control/skins/registry.ts`

```ts
export type MissionControlSkinId = 'paper' | 'widgets' | 'hud'

export const MISSION_CONTROL_SKINS: readonly MissionControlSkinId[] =
  ['paper', 'widgets', 'hud']

/** Flipped to 'paper' in PRP 04, deliberately last (epic decision 3) so every
 *  earlier PR leaves the page looking exactly like it does today. */
export const DEFAULT_MISSION_CONTROL_SKIN: MissionControlSkinId = 'hud'

export const MC_SKIN_COOKIE = 'business-os-mc-skin'

export function isMissionControlSkinId(v: string | undefined | null): v is MissionControlSkinId
```

All three ids are declared **now**, even though only `hud` has a tree. A cookie
naming an unbuilt skin must resolve to the default rather than crash — cover
that in the unit test below.

### 2. Server-side resolution — `page.tsx`

`page.tsx` reads the cookie, resolves it through `isMissionControlSkinId`, and
renders the matching tree. Per Hazard 5, each tree is a `next/dynamic` import so
the unselected skins ship neither JS nor CSS.

It also sets `data-mc-skin` on `<html>` — Hazard 3 requires it there, not on a
subtree, so portalled modals inherit it. Since `layout.tsx`'s `<html>` is
rendered above this route, the page cannot set the attribute directly; use a
tiny client component that sets and clears it on mount/unmount
(`skins/SkinAttribute.tsx`). Clearing on unmount matters: leaving
`data-mc-skin` on `<html>` after navigating away would arm every `.mc-` rule on
pages Mission Control does not own.

Note `cookies()` opts the route into dynamic rendering. `/mission-control` is
already behind `RouteGuard` and reads live board data, so nothing is lost.

### 3. Relocate the existing tree — a pure move

Move all 9 components from `components/` to `skins/hud/`, unchanged except
import paths (`../types` → `../../types`, etc.). **No restyling in this PRP.**
`skins/hud/index.ts` exports `MissionControlShell` as that skin's entry point.

The feature barrel (`src/features/mission-control/index.ts`) stops exporting a
concrete shell — `page.tsx` now resolves one. Keep the barrel exporting the
shared core so future skins have one import path.

Leave `components/` deleted rather than empty.

### 4. `useMissionControlSkin()` — `hooks/useMissionControlSkin.ts`

A client hook returning `{ skin, setSkin }`. `skin` comes from a prop-threaded
value (the server already knows it) rather than re-reading the cookie in the
client — one source of truth. `setSkin` writes the cookie
(`document.cookie`, `path=/`, `SameSite=Lax`, a long `Max-Age`; **not**
`HttpOnly`, it must be client-writable) and calls `router.refresh()` so the
server re-renders the new tree.

No consumer yet — PRP 02 adds the first. Ship it here so the seam is complete
and testable in one PR.

### 5. Tests — `skins/registry.test.ts`

Pure-logic, matching the epic's existing vitest posture:

- every id in `MISSION_CONTROL_SKINS` passes `isMissionControlSkinId`
- `undefined`, `null`, `''`, `'Paper'`, `'nope'` all fail
- `DEFAULT_MISSION_CONTROL_SKIN` is itself a member of the list — cheap, and it
  is exactly the assertion that breaks loudly if PRP 04 mistypes the flip

## Acceptance

1. `/mission-control` renders **byte-identically** to `main` for a user with no
   cookie. Diff the rendered markup if unsure; this is the whole point of the
   PRP.
2. Setting `business-os-mc-skin=paper` by hand (no such tree yet) still renders
   the `hud` tree without error — the unknown-id path.
3. `data-mc-skin` is present on `<html>` while on `/mission-control` and gone
   after navigating away.
4. `npm run typecheck`, `npm run test`, `npm run i18n:lint`, `npm run build` all
   green.
5. **The three shared-core suites pass unchanged** — `merge.test.ts`,
   `selectors.test.ts`, `board-handoff.test.ts`. Not "pass"; *unchanged*. If a
   move required editing them, something presentational lives in the core and
   must be moved out instead.
6. Build output confirms the skin trees are separate chunks, not bundled into
   the route's main chunk (Hazard 5). With one skin this is a formality — check
   it now, while it is cheap, because it is invisible later.

## Out of scope

- Any visual change whatsoever.
- The Settings picker and the on-page switcher (PRP 02).
- Touching `theme-context.tsx` or `layout.tsx`'s blocking script (Hazard 2).
- Touching `lib/`, `stores/`, `types/`, `data/`, or `hooks/` beyond adding
  `useMissionControlSkin.ts`.

## Verification note

Everything above is verifiable without a browser except acceptance 1 and 3,
which are checkable from rendered markup rather than by looking at the page.
State plainly in the PR that no visual pass was run.
