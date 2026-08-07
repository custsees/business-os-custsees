# PRP 02: The tour engine — spotlight, coach marks, store, anchor integrity

> **Epic:** Guided Tour (`guided-tour`)
> **Status:** ✅ Implemented (2026-08-07, PR TBD) — typecheck/test/i18n:lint/
> build all green; the anchor-integrity test was verified to actually fail
> (temporarily renamed a `data-tour` attribute, confirmed both assertions
> broke, reverted). The manual browser pass in the Verification Plan is
> still open, per the epic's standing verification-gap note.
> **Dependencies:** 01 (the `guide` module gates the engine too; journey cards
> are where tours launch from)
> **Ships:** the machinery, plus one throwaway smoke journey so this PRP is
> verifiable standalone

**Implementation note:** the store's `TourState` interface grew one member
beyond the PRP's own sketch — `resume(id, stepIndex, steps)`, distinct from
`start`. Reading `sessionStorage` at module scope (as the original sketch
implied) would make the store's initial state differ between SSR (always
null) and the client's first render (possibly restored), a hydration
mismatch. `resume` is called from a post-mount effect in `TourHost`
instead, so the first client render always matches the server.

---

## Goal

Build the overlay system: a step registry, a store that survives route
changes, an SVG-mask spotlight, an anchored coach mark, a mobile card-stack
renderer, and — most importantly — **a CI test that fails when a step points
at an element nobody renders**.

No real journey content ships here. PRP 03 does that.

## Ground truth (verified 2026-08-07)

- **Mount point:** `src/app/(main)/dashboard-shell.tsx` already hosts the
  app-wide singletons at the bottom of its tree: `<SearchDialog />`,
  `<KeyboardShortcutsHelp />`, `<RuntimeStatusPill />`, all inside a
  `{!drawFullscreen && (...)}` guard. `<TourHost />` belongs there.
- **z-index ceiling is `z-[110]`**, held by two things:
  `src/features/autonomy/components/board/JobDrawer.tsx:151` and
  `src/shared/components/toast/ToastProvider.tsx:84`. `Modal.tsx` is
  `z-[100]`. **The tour must spotlight elements inside `JobDrawer`**, so the
  tour layer claims `z-[200]`. Do not reuse an existing value.
- **Overlay primitive to copy, not extend:** `src/shared/components/Modal.tsx`
  has the portal + Esc + scroll-lock + focus pattern. The tour is *not* a
  modal (it must not scroll-lock, and clicks must reach the spotlit element),
  so copy the idioms rather than wrapping the component.
- **Motion tokens:** `--duration-fast: 120ms`, `--duration-normal: 200ms`,
  `--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)` in `globals.css`.
  `prefers-reduced-motion` is honored in 5 places — match that.
- **Mobile:** `useIsMobile()` from `src/shared/hooks/useMediaQuery.ts` is the
  house breakpoint hook, already used by `DashboardShell` and `SidebarNav`.
  Use it, not a raw media query.
- **Test runner:** `vitest.config.ts` is Node-environment, `include:
  ['src/**/*.test.ts']`, **no jsdom, no React Testing Library.** Everything
  tested here must be a pure function or a filesystem scan. Do not add jsdom.
- `scripts/i18n-lint.mjs` will scan these components. All copy through
  `next-intl`.

## Detailed changes

### 1. Types — `src/features/guide/types/tour.ts`

```ts
export type TourId = 'automate-a-job' | 'talk-to-your-agent'
  | 'hire-a-blueprint' | 'read-the-map' | '__smoke'

export interface TourStep {
  /** Stable id; also the i18n key suffix. Unique within a tour. */
  id: string
  /** The `data-tour` value this step spotlights. null = centered card, no anchor. */
  anchor: string | null
  /** Where the coach mark prefers to sit. The engine flips it if it won't fit. */
  placement: 'top' | 'bottom' | 'left' | 'right' | 'center'
  /** Route this step needs. The engine navigates before showing the step. */
  route?: string
  /** Advance when the anchored element fires this. Hybrid mode (decision 4). */
  advanceOn?: 'click' | 'none'
  /** PRP 03 fills these in; the engine must already honor them. */
  requiresModule?: ModuleId
  requiresRole?: UserRole[]
}

export interface TourDef {
  id: TourId
  steps: TourStep[]
  /** Final-step agent handoff (decision 10). The draft is i18n'd, not here. */
  handoff: boolean
}
```

`requiresModule` / `requiresRole` are **declared and honored here** even
though nothing uses them until PRP 03. Retrofitting gating into a running
engine is how tours end up with per-step special cases.

### 2. Store — `src/features/guide/stores/tour-store.ts`

Zustand, matching the house pattern (`src/shared/stores/*.ts`). **State must
live outside the React tree** because steps change routes, which unmounts
everything below `<main>`.

```ts
interface TourState {
  activeTour: TourId | null
  stepIndex: number
  /** Steps skipped by gating, so the progress rail shows honest numbers. */
  visibleSteps: TourStep[]
  start: (id: TourId, steps: TourStep[]) => void
  next: () => void
  back: () => void
  stop: (reason: 'completed' | 'dismissed') => void
}
```

Persist `{ activeTour, stepIndex }` to `sessionStorage` under
`mc_activeTour` — matching the existing `mc_*` key convention
(`mc_lastRoute`, `mc_cachedRole`, `mc_activeChatSessionId`). **`sessionStorage`,
not `localStorage`**: an in-flight tour should not resurrect in a new tab a
week later. Completed-tour *progress* is a separate concern — §7.

Wrap every storage access in `try/catch`; Safari private mode throws. The
existing `useAskAgent.ts` does exactly this and comments why.

### 3. Progress storage behind an interface — `src/features/guide/lib/tour-progress.ts`

Decision 7: `localStorage` now, account-backed later as a one-file change.

```ts
export interface TourProgressStore {
  completed(): Promise<TourId[]>
  markComplete(id: TourId): Promise<void>
  reset(): Promise<void>
}

/** localStorage-backed. Key: `mc_tourProgress` (JSON array of TourId). */
export const localTourProgress: TourProgressStore
```

`async` even though the local implementation is synchronous — otherwise
swapping in a fetch-backed store later changes every call site's signature,
which is precisely the refactor this interface exists to prevent.

Unit-test `localTourProgress` against a minimal in-memory `Storage` stub
(pure logic, no jsdom needed): unknown ids are ignored, duplicates do not
accumulate, malformed JSON degrades to `[]` instead of throwing.

### 4. Spotlight — `src/features/guide/components/tour/Spotlight.tsx`

**Use an SVG mask.** Not four positioned divs (seams at the corners, no
radius), not `box-shadow: 0 0 0 9999px` (cannot blur, poor radius control).

```tsx
<svg className="fixed inset-0 z-[200] pointer-events-none" width="100%" height="100%">
  <defs>
    <mask id="tour-cutout">
      <rect width="100%" height="100%" fill="white" />
      <rect x={r.x - PAD} y={r.y - PAD} width={r.width + PAD*2} height={r.height + PAD*2}
            rx={RADIUS} fill="black" />
    </mask>
  </defs>
  <rect width="100%" height="100%" fill="rgb(0 0 0 / 0.62)" mask="url(#tour-cutout)" />
</svg>
```

Requirements:

- **Clicks must reach the spotlit element.** The SVG is `pointer-events:
  none` throughout. A *separate* transparent `<div>` covers everything
  **except** the cutout only if we need to block stray clicks — and per
  decision 4 (hybrid) we do not: the user may click anywhere, the tour just
  does not advance unless they hit the anchor. Simpler and less trapping.
- **Animate the cutout `x/y/width/height` between steps** with
  `--duration-normal` / `--ease-out-expo`. Under
  `prefers-reduced-motion: reduce`, jump instantly.
- **Re-measure on `resize`, `scroll` (capture phase, so inner scroll
  containers count), and via a `ResizeObserver` on the anchor.** Throttle
  through `requestAnimationFrame` — the shell already uses this exact idiom
  for its visual-viewport sync.
- **Scroll the anchor into view before measuring**
  (`scrollIntoView({ block: 'center', behavior })`, `behavior: 'auto'` under
  reduced motion).
- **Anchor missing at runtime** → do not render a spotlight over nothing.
  Fall back to the centered/unanchored card and log once to `console.warn` in
  dev. The CI test in §8 is what prevents this in the first place; this is
  the runtime seatbelt.

### 5. Coach mark — `src/features/guide/components/tour/CoachMark.tsx`

A portalled card at `z-[201]` (above the spotlight rect) containing:
step title, body, a progress rail (`3 / 7`), Back, Next/Finish, and a Skip
that calls `stop('dismissed')`.

Placement math lives in a **pure, tested** module —
`src/features/guide/lib/placement.ts`:

```ts
export interface Rect { x: number; y: number; width: number; height: number }

/** Preferred side, flipped if it overflows, then shifted along the cross axis to fit. */
export function placeCoachMark(
  anchor: Rect,
  card: { width: number; height: number },
  viewport: { width: number; height: number },
  preferred: TourStep['placement'],
): { x: number; y: number; side: TourStep['placement']; arrowOffset: number }
```

~80 lines. No `@floating-ui/react` — see the epic's "Deliberately out of
scope" for why, and note it is a reversible call if the math fights back.

Test cases: preferred side is honored when it fits; flips top↔bottom and
left↔right when it does not; shifts along the cross axis to stay in-viewport
without ever detaching from the anchor; `arrowOffset` stays within the card's
width after shifting; `placement: 'center'` ignores the anchor entirely; a
card larger than the viewport still returns in-bounds coordinates.

Also: `role="dialog"`, `aria-modal="false"` (it is not modal — the app
underneath stays live), focus moves to the card on step change, Esc calls
`stop('dismissed')`, Left/Right arrows map to Back/Next.

### 6. Mobile renderer — `src/features/guide/components/tour/TourCardStack.tsx`

Decision 8. When `useIsMobile()` is true, render **no spotlight and no
anchoring**. A full-width sheet from the bottom shows the same step title +
body, the same progress rail, and the same Back/Next. Route changes still
happen (a step's `route` is honored) so the user lands on the right surface;
they simply are not told which pixel to look at.

Rationale to keep in the code comment: `dashboard-shell.tsx` carries ~150
lines of visual-viewport keyboard choreography and the sidebar is a
`-translate-x-full` fixed overlay. Anchored measurement fights both.

### 7. Host — `src/features/guide/components/tour/TourHost.tsx`

Single mount in `dashboard-shell.tsx`, inside the existing
`{!drawFullscreen && (...)}` block alongside `<SearchDialog />`:

```tsx
<TourHost />
```

Responsibilities, in order:

1. Read `activeTour` from the store; render nothing when null (**cheap
   no-op for every user who never starts a tour** — this component is in the
   tree on every route).
2. Resolve the tour def, filter steps by `requiresModule` (via
   `useModules()`) and `requiresRole` (via the existing auth hook) into
   `visibleSteps`.
3. On step change: if `step.route` differs from the current pathname,
   `router.push` and wait for the anchor to appear before measuring — poll
   via `MutationObserver` with a **hard timeout (~2s)**, then fall back to
   the unanchored card. A tour must never hang on a missing element.
4. Render `<TourCardStack/>` on mobile, `<Spotlight/> + <CoachMark/>` on
   desktop.
5. On `advanceOn: 'click'`, attach a listener to the anchor element that
   calls `next()`. Remove it on step change. **Do not `preventDefault`** —
   the user's real click must still do its real thing (decision 5: the tour
   navigates and opens, it does not simulate).
6. On the last step: if `handoff`, render the agent-handoff CTA
   (PRP 03 supplies the drafts) and call `markComplete` via the progress
   store when the tour ends with `'completed'`.

### 8. ⭐ Anchor-integrity test — `src/features/guide/lib/anchors.test.ts`

**This is the most important file in the PRP.** Epic hazard #1.

A pure filesystem scan, no jsdom, fits the existing Node-env vitest config:

```ts
// Walk src/**/*.tsx, collect every literal `data-tour="<id>"`.
// Walk the tour registry, collect every step.anchor that is non-null.
// Assert: every registered anchor exists in the rendered set.
```

Assertions:

1. **Every non-null `step.anchor` appears as a `data-tour` literal somewhere
   in `src/`.** Fails CI the moment a component is renamed or an attribute
   dropped.
2. **Every `data-tour` attribute in `src/` is referenced by at least one
   step.** Catches orphan attributes left behind by a deleted step — dead
   markup that later confuses whoever greps for it.
3. **Step ids are unique within a tour**, and every step has a matching i18n
   key in **both** `es.json` and `en.json` (`guide.tours.<tourId>.steps.<stepId>.title`
   / `.body`). This catches the failure `next-intl` turns into a runtime
   throw, at build time instead.

Implement the scan with `node:fs` `readdirSync` + a regex, mirroring
`scripts/i18n-lint.mjs`'s `walk()` — same `SKIP_DIRS` set. Deliberately not
a real parser, for the same reason that script says so.

**Anchors must be written as plain string literals** (`data-tour="job-drawer.build"`),
never composed (`data-tour={`job-${x}`}`). Put this rule in a comment above
the registry; the test cannot see through interpolation and would silently
pass on an anchor it never verified.

### 9. Anchor naming convention

`<surface>.<element>`, lowercase, dot-separated:
`autonomy.build-button`, `board.project-rail`, `chat.composer`,
`sidebar.guide`. Document in the registry file header. The test in §8
enforces existence, not naming — keep the convention by review.

### 10. The smoke journey — `__smoke`

Three steps, no gating, so this PRP is independently verifiable:

1. `anchor: 'sidebar.chat'`, `placement: 'right'` — proves anchoring +
   flipping against a real element.
2. `anchor: null`, `placement: 'center'` — proves the unanchored path.
3. `anchor: 'sidebar.guide'`, `route: '/guide'`, `advanceOn: 'click'` —
   proves cross-route navigation + click-to-advance.

Reachable only via `?tour=__smoke` (PRP 04 builds the param; until then, a
temporary dev-only button on `/guide` is acceptable — **delete it in PRP 04**).
Add the two `data-tour` attributes to `SidebarNav.tsx`.

**`__smoke` and its i18n keys are deleted in PRP 05**, once four real
journeys make it redundant. Note that in its registry comment so it does not
become permanent furniture.

## i18n keys

~20 keys for this PRP (chrome only; journey copy comes later):

```
guide.tour.next
guide.tour.back
guide.tour.finish
guide.tour.skip
guide.tour.progress          // "{current} of {total}" — ICU
guide.tour.closeAria
guide.tour.handoffCta        // "Or just ask the agent"
guide.tours.__smoke.name
guide.tours.__smoke.steps.<id>.title   // × 3
guide.tours.__smoke.steps.<id>.body    // × 3
```

## Verification Plan

### Automated

```bash
npm run typecheck
npm run test          # placement.test.ts, tour-progress.test.ts, anchors.test.ts
npm run i18n:lint
npm run build
```

**Prove the anchor test actually bites** — this is not optional, an
integrity test nobody has seen fail is not known to work:

```bash
# temporarily rename one data-tour attribute in SidebarNav.tsx
npm run test          # must FAIL on assertion 1
# revert
```

### Manual (requires a browser — the primary gap this epic carries)

1. Start `__smoke`; the spotlight cuts out the sidebar item cleanly, with a
   radius, no seams.
2. Resize the window mid-step — the cutout and card follow.
3. Scroll a step whose anchor is inside a scroll container — the cutout
   tracks.
4. Step 3 changes route and the card reappears anchored on the new page.
5. Clicking the real anchored element advances AND performs its own action.
6. Esc dismisses; reload mid-tour resumes at the same step (sessionStorage).
7. Spotlight an element inside `JobDrawer` (`z-[110]`) — the tour renders
   **above** it. This is the specific reason for `z-[200]`.
8. Mobile width: card stack, no spotlight, route changes still work.
9. `prefers-reduced-motion: reduce` (DevTools → Rendering): no animated
   cutout travel, no scroll animation.
10. Both themes, both locales.

## Deliberately out of scope for this PRP

- Real journey content — PRP 03/05.
- `?tour=` param, Settings rows, sidebar help icon, auto-start — PRP 04.
- Any tour-driven write to app data — forbidden epic-wide (decision 5).
- jsdom / React Testing Library. The engine's testable core is deliberately
  factored into pure functions precisely so the runner does not have to
  change.
- Blocking interaction outside the cutout. Considered and rejected in §4:
  hybrid advance makes trapping unnecessary, and a click-trap is the single
  most-complained-about behavior in tour products.
