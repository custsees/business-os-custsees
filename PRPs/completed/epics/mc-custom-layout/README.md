# EPIC: Mission Control Custom Layout (`mc-custom-layout`)

> **Status:** Done (2026-08-16, after two post-ship repair rounds — see
> [PRP 05](05-live-browser-fixes.md) and
> [PRP 06](06-transform-cascade-collision.md)). PRPs 01–04 shipped a feature
> that passed every offline gate and **did not work at all**: the tiles
> could not be dragged or resized and rendered stacked on top of each other.
> Four defects were behind that — an i18n namespace crash, an unvalidated
> persisted layout, tile components that swallowed react-grid-layout's
> cloned `ref`/`className`/`style`, and finally the first-order one, a skin
> entrance animation whose `transform` outranked react-grid-layout's inline
> position in the CSS cascade and pinned every tile to the origin forever.
> All four are fixed and the feature is now verified working in a real
> browser (dev and production build) across all three skins, every
> breakpoint, and every interaction. Read PRP 06's closing section before
> writing the verification plan for the next UI epic in this repo.
>
> Scoped 2026-08-16 from direct owner feedback
> on a screenshot of the Widgets skin ("i sdhoulb be able to resize the
> diffrenet rectanfles on each view and move to different places as needed"),
> with three load-bearing decisions confirmed via AskUserQuestion (see
> [Fixed decisions](#fixed-decisions)). All 4 PRPs shipped, each independently
> merged to `main` the same day scoping finished (PRs #138-#141).
>
> `react-grid-layout` ^2.2.4's OWN recommended API turned out to be
> hook-based (`useContainerWidth`, `ResponsiveGridLayout`) rather than the
> `Responsive` + `WidthProvider` HOC pairing hazard 1/2 and PRP 01's own
> draft assumed — the package still ships that pairing under a `legacy`
> entry point for v1 compatibility, but its own docs call `useContainerWidth`
> the thing that "replaces the `WidthProvider` HOC," so `GlanceGrid` uses
> that instead. Same outcome (a measured container width feeding a
> responsive grid), not the deprecated path.
>
> Each skin surfaced a real, skin-specific ground-truth gap PRP 01's own
> `<GlanceGrid>` had to absorb rather than special-case: Paper's `skin.css`
> reflows at 1000px/560px on a 6-column grid, not Widgets' 980px/480px on 4
> columns, so `GlanceGrid` gained `breakpoints`/`cols` props (PRP 02); HUD's
> `.mc-tile--anchor` was doing two unrelated jobs (grid-column/row span AND
> a glow ring) that had to be split so the visual half survived losing the
> layout half (PRP 03); Paper also had a typographic rule
> (`.mc-tile-priorities .mc-chip-row-title`) piggybacking on the same class
> grid placement used, which would have silently disappeared if `areaClass`
> had simply been dropped — decoupled into its own `emphasis` prop instead.
>
> Hazard 5 (accessibility) resolved to a confirmed, not assumed, finding:
> read `react-draggable`'s and `react-resizable`'s own source directly (both
> npm packages this library's drag/resize is built on) — zero keydown
> handlers, zero ARIA attributes, anywhere. PRP 04 built a real keyboard
> fallback, not a documentation-only acknowledgment: every tile renders
> `<GlanceWidgetControls>` (move up/down/left/right, grow, shrink), revealed
> on `:focus-within` as well as `:hover` so Tab actually reaches it, calling
> `store.ts`'s `moveWidgetInLayout`/`resizeWidgetInLayout` — pure functions
> using the SAME collision-resolving primitives (`moveElement`,
> `verticalCompactor`) react-grid-layout's own mouse drag calls internally,
> confirmed importable and correct via a plain Node script before being
> trusted, then unit-tested for real (24 tests in `store.test.ts`, covering
> collision-push, every clamp, and the "unknown id is a no-op" case) — this
> repo's usual "pure-logic unit tests only" scope, extended to genuinely new
> interactive logic rather than left as an unverified closure inside a
> component with no test harness.
>
> Hazard 3 (breakpoint-scoped persistence) resolved cleanly by construction:
> `GlanceLayout` has always stored a full `{lg, sm, xs}` object, and reading
> `findOrGenerateResponsiveLayout`'s own source confirmed it always takes the
> "use the explicit layout for this breakpoint" fast path rather than
> stretching a different breakpoint's saved arrangement — so a user who has
> only ever customized desktop and later opens on mobile sees THAT skin's
> own default mobile layout, not a scaled desktop one. Verified by reading
> the library's source, not by driving an actual viewport resize (no
> browser here).
>
> What every PRP in this epic could not verify, stated plainly rather than
> assumed: the actual drag/resize feel, hover states, and restyled chrome in
> a real browser — the same standing gap every UI epic in this repo has
> recorded. `npx tsc --noEmit`, `npx vitest run` (885/885 by the end, up
> from 861 before this epic), `npm run i18n:lint`, and `npm run build` were
> clean after every one of the 4 PRPs; `.next/static/chunks` was inspected
> after PRP 01 to confirm `react-grid-layout`'s code lands in exactly one JS
> + one CSS chunk, not scattered into other routes' bundles.

## Goal

Let the owner freely drag-resize and reposition the "Day at a Glance" tiles
in `/mission-control` — Top priorities, Needs a response, Today's schedule,
Waiting on, Deadlines, and (Widgets skin only) Today's momentum — and have
that arrangement persist per skin, across all three skins (Paper, Widgets,
HUD).

## Ground truth (verified 2026-08-16)

- **The five glance tiles are the same conceptual unit in all three skins**,
  just rendered differently. Confirmed by reading all three `DayAtAGlance.tsx`
  files: each independently defines a `Tile`/`Tile` component wrapping
  identical data (`topPriorities`/`needsResponse`/`todaysSchedule`/
  `waitingOn`/`upcomingDeadlines` from `lib/selectors.ts`) with the same five
  section keys. What differs is purely presentational:
  - **Paper** (`skins/paper/DayAtAGlance.tsx` + `skin.css:267-279`): an
    irregular `.mc-bento` using CSS `grid-template-areas` — priorities spans
    4 wide × 2 tall, schedule 2×2, the rest 2×1 — hardcoded, not
    user-changeable.
  - **HUD** (`skins/hud/DayAtAGlance.tsx`): a `.mc-bento` where priorities
    gets a `.mc-tile--anchor` modifier (larger, glowing ring); the other four
    are uniform.
  - **Widgets** (`skins/widgets/DayAtAGlance.tsx`): a true CSS Grid
    (`.mc-grid`, `repeat(4, 1fr)`) with a sixth widget — `MomentumRings` — as
    `.mc-w-lg` (2×2), the five glance tiles as `.mc-w-md`/`.mc-w-sm`. This is
    the only skin already using a *uniform* grid, and the one the owner's
    screenshot was of — the natural starting point for PRP 01.
- **These tiles are demo-only today.** `DayAtAGlance` is only mounted while
  `demo` is on in all three shells (`demo-mode` epic, PRP 02) — the fixture
  Slack/Gmail/Calendar data it reads has no real-data equivalent. This epic
  does not change that; a custom layout is being built for content that is
  itself gated behind the demo switch, which is fine (the owner's own
  screenshot had the Demo badge visible) but worth stating plainly: this
  feature has no effect on the page with demo off.
- **Scope call, made here rather than re-asked:** this epic covers the
  Day-at-a-Glance tile grid only — not the Task board, not `RealBoardTasks`,
  not the masthead. Those are structurally different (a Kanban board, a
  real-data list) where "resize and reposition" doesn't map onto a sensible
  interaction, and they're not what the owner's screenshot showed. If a
  future request wants those customizable too, that's a new, separate scope
  decision, not an extension of this one.
- **No existing library does free resize.** `@dnd-kit` (already a dependency,
  used by the real Kanban board and PRP 04 of `demo-mode`'s `DemoBoard`) is a
  drag-and-drop toolkit with no resize primitives — building collision
  detection, compaction, and resize handles on top of it from scratch would
  be a large, risky undertaking closer to reimplementing `react-grid-layout`
  than using it.
- **`react-grid-layout` is a viable addition**, checked before committing to
  it: peer dependency `react >= 16.3.0` (this app runs React 19 — compatible),
  ships its own TypeScript types (`dist/index.d.ts`), MIT-licensed, ~440KB
  unpacked. It's the standard tool for exactly this shape of feature (used by
  Grafana and most dashboard products) — drag, resize, collision, compaction,
  and **responsive per-breakpoint layouts** out of the box via its
  `Responsive` + `WidthProvider` wrapper, which matters here because each
  skin already has its own `@media` breakpoints (980px/480px) that a
  desktop-saved custom layout must not silently break on mobile.
- **No existing localStorage key collision risk**: `useMissionControlStore`
  persists to `business-os-mission-control`; the `mc:` prefix is separately
  owned by `src/shared/stores/tasks-store.ts` (an unrelated, older use — see
  that store's own header comment); demo mode's own keys are
  `business-os-demo:*` (`src/lib/demo-mode.ts`). This epic's layout keys need
  their own distinct namespace — `business-os-mc-layout:<skin>` — to avoid
  drifting into any of those three.

## Fixed decisions

Confirmed by the owner via AskUserQuestion, 2026-08-16. Do not relitigate
while implementing; if one turns out to be wrong, say so in the PRP's status
block and stop.

1. **Free resize, not preset sizes or reorder-only.** Drag corner/edge
   handles to any width/height, like a real dashboard builder — not cycling
   through sm/md/lg, not drag-to-reorder among fixed sizes. This is the
   decision that makes `react-grid-layout` (or an equivalent) necessary
   rather than optional.
2. **All three skins**, not Widgets alone. Each skin gets its own PRP because
   none share a layout system today (see Ground truth) — this is
   genuinely three integrations, not one shared component with three
   coats of paint.
3. **Persist to `localStorage`**, not session-only, not a Supabase table.
   Matches this feature's own local, presentational nature — no
   installation-wide "everyone sees my layout" requirement was asked for,
   and one wasn't implied either.

## Scope

Four PRPs. PRP 01 must land before 02/03 (it builds the shared
`<GlanceGrid>` wrapper and the persistence contract, applied to Widgets
first); 02 and 03 are independent of each other once 01 is in; 04 closes the
epic.

1. [01-grid-core-and-widgets-skin.md](01-grid-core-and-widgets-skin.md) —
   add `react-grid-layout`, build the shared widget-registry +
   `<GlanceGrid>` wrapper + localStorage persistence contract, apply it to
   the Widgets skin (already a uniform grid — the closest fit, and what the
   owner's screenshot was of).
2. [02-paper-skin-integration.md](02-paper-skin-integration.md) — convert
   Paper's hardcoded `grid-template-areas` bento to `<GlanceGrid>`, restyled
   in Paper's acrylic-slab visual language.
3. [03-hud-skin-integration.md](03-hud-skin-integration.md) — convert HUD's
   anchor-tile bento to `<GlanceGrid>`, restyled in HUD's glass-panel visual
   language.
4. [04-responsive-and-polish.md](04-responsive-and-polish.md) — responsive
   per-breakpoint layouts (so a desktop customization doesn't silently break
   at 480px), a "Reset layout" affordance per skin, keyboard-accessibility
   pass for drag/resize, and `docs/MISSION-CONTROL.md` updates.

## Hazards

Named now so no PRP has to rediscover them.

1. **`react-grid-layout` ships its own CSS** (`react-grid-layout/css/styles.css`,
   `react-resizable/css/styles.css` for the resize handles) that must be
   imported once, globally or per-skin, and then RESTYLED per skin — its
   default look (thin gray resize handle, plain drag cursor) will look
   completely out of place against Paper's acrylic slabs or HUD's glass
   panels. Budget real design time per skin, not just a wiring pass.
2. **SSR/hydration**: `react-grid-layout`'s `WidthProvider` measures the
   container via `ResizeObserver`/`getBoundingClientRect`, which doesn't
   exist during SSR. Mission Control's shells already have an established
   pattern for this exact class of problem (`now` starting `null`, filled in
   a mount effect) — follow it; don't render the grid with a guessed width
   during SSR.
3. **The "which layout is real" question.** A custom layout must be scoped
   to `(skin, breakpoint)`, not just `skin` — see Ground truth's
   responsive-breakpoint note. Decide this in PRP 01 as part of the
   persistence contract, not deferred to PRP 04, or PRP 02/03 will each
   invent their own shape.
4. **Demo-mode interaction.** `DayAtAGlance` only mounts while `demo` is on.
   The grid/persistence code itself must not import anything from
   `features/*/demo/*` or read `useDemoMode()` beyond what the shell already
   passes down — this is a presentation-layout feature, not a demo-data
   feature, and must stay outside `demo-mode`'s own safety boundary
   (`src/lib/demo-mode-seal.test.ts` scans routes, not client components, so
   this isn't a CI-enforced constraint, but keep the layers separate anyway:
   a layout preference is real user data, unlike anything under `*/demo/*`).
5. **Reduced motion / accessibility.** Free drag-resize is a mouse/touch-first
   interaction. `react-grid-layout` has some keyboard support but it is not
   equivalent to full keyboard operability out of the box — PRP 04 must
   verify what's actually reachable via keyboard and decide whether a
   non-drag fallback (e.g., a "layout" menu with the same preset-cycling
   PRP 01's rejected option would have offered) is owed for keyboard-only
   users, rather than silently shipping a mouse-only feature.
6. **Bundle size.** `react-grid-layout` (~440KB unpacked, smaller minified/
   gzipped) should be dynamically imported (`next/dynamic`, `ssr: false`)
   scoped to Mission Control only — it must not land in the shared app
   bundle every other route pays for.

## Verification

Every PRP: `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
`npm run build`.

> **Corrected 2026-08-16 (PRP 06).** This section used to say "No live
> browser click-through is available in this environment (the standing gap
> every UI epic in this repo has recorded)". **That was wrong**, and
> believing it is the direct cause of PRPs 01–04 shipping a feature that did
> not work at all. All four passed every gate above; the tiles never moved.
>
> A headless browser IS reachable from here — drive Chromium over the
> DevTools Protocol from plain Node (`Runtime.evaluate`, `Page.navigate`,
> `Page.captureScreenshot`, `Input.dispatchMouseEvent`; the `browse` skill
> itself will not start in this sandbox, which is what made the gap look
> environmental). Authenticate by minting a Supabase session server-side
> (`admin.generateLink` → `verifyOtp({token_hash})` on the anon client) and
> writing it into the `sb-<ref>-auth-token` cookie in the `base64-`-prefixed
> base64url JSON shape `@supabase/ssr` expects. See PRP 05 for the full
> recipe, PRP 06 for what only a browser could have caught.
>
> For anything whose acceptance criterion is "the user can drag it", a green
> build is not evidence. Check `getComputedStyle`, not just the `style`
> attribute — the entire PRP 06 bug lives in the gap between those two.
