# PRP 04: Responsive layouts, reset UI, accessibility, docs

> **Epic:** Mission Control Custom Layout (`mc-custom-layout`)
> **Status:** Done (2026-08-15) — the epic's closing PRP.
>
> **Responsive verification** resolved by reading `react-grid-layout`'s own
> `findOrGenerateResponsiveLayout` source rather than assuming: since
> `GlanceLayout` always carries a fully-populated `{lg, sm, xs}` (every
> skin's default layout defines all three, and `reconcileLayout` guarantees
> a persisted-but-partial one gets filled in), that function's own
> "existingLayout = layouts[breakpoint]; if present, use it" fast path is
> always taken — a desktop-only customization can never leak into or
> distort the mobile default. No live viewport-resize test was possible
> here (no browser), so this is a source-verified guarantee, stated as
> such, not an observed one.
>
> **Reset layout**: one small control per skin (`GlanceGrid`'s own
> `.mc-gw-reset` button, shared across skins, each restyled via its own
> `skin.css`), shown only once `readPersistedLayout` confirms a
> customization actually exists — calls `resetPersistedLayout` +
> `setLayout(defaultLayout)`. Confirmed BEFORE writing it, by reading
> `useResponsiveLayout`'s own source, that `ResponsiveGridLayout`'s
> `layouts` prop is genuinely re-synced on every deep change (a
> `useEffect` + `deepEqual` check), not merely consumed once at mount —
> otherwise a reset click would update this component's state without the
> library ever re-rendering to match.
>
> **Accessibility**: confirmed (not assumed) react-grid-layout's drag/resize
> is mouse/touch-pointer only, by reading `react-draggable`'s and
> `react-resizable`'s own source — zero keydown handlers, zero ARIA
> attributes. Built the real fallback the PRP's own text offered as an
> option: `<GlanceWidgetControls>`, a small per-tile button cluster (move
> ×4, grow, shrink) revealed on `:focus-within` as well as `:hover`,
> wired via a `GlanceGridActionsContext` so each skin's own Tile component
> can render it without `GlanceGrid` needing to know that skin's markup.
> The actual move/resize math (`moveWidgetInLayout`/`resizeWidgetInLayout`)
> was extracted into `store.ts` as pure functions — verified importable and
> correct via a plain Node script BEFORE being wired into the component,
> then unit-tested for real (24 tests: collision-push on move, every
> direction's clamp, grow/shrink bounds, the "unknown id is a no-op" case)
> — this repo's usual "pure logic only, no component harness" test scope,
> extended here because this is genuinely new interactive logic, not just
> visual chrome.
>
> **Docs**: `docs/MISSION-CONTROL.md` gained a "Custom Day-at-a-Glance
> layout" section covering scope, the demo-mode boundary, the persistence
> key, the architecture, and how to add a future glance widget id.
>
> Verified: `npx tsc --noEmit`, `npx vitest run` (885/885), `npm run
> i18n:lint`, `npm run build` all clean. Not verified here: the actual
> drag/resize feel, hover/focus reveal, and keyboard-control interaction in
> a real browser — the same standing gap every PRP in this epic has
> recorded.
> **Dependencies:** PRPs 01-03 (all three skins must be converted before this
> closes the epic).
> **Branch:** `feat/mc-layout-polish`, from `main` after PRP 03.
> **Ships:** the epic's closing pass — per-breakpoint layout verification,
> a "Reset layout" control per skin, an accessibility decision (and
> implementation) for non-mouse users, and doc updates.

---

## Goal

Turn three individually-working skin integrations into one coherent,
finished feature — the same role PRP 08 played for `demo-mode`.

## Detailed changes

### 1. Responsive verification

For each skin, confirm a layout customized at desktop width (`lg` breakpoint)
doesn't produce a broken or overlapping arrangement at `sm`/`xs` — RGL's
`Responsive` wrapper stores layouts PER breakpoint (epic hazard 3), so this
should mostly work by construction, but verify the FALLBACK behavior
specifically: a user who has only ever customized `lg` and then visits on
mobile for the first time should see a sane `xs` layout (the skin's own
default, not a stretched/broken version of their desktop customization).

### 2. "Reset layout" control

One small control per skin (near the existing skin-switcher corner, or
inside the glance-grid header) that calls `resetPersistedLayout(skin)`
(PRP 01) and reloads the default arrangement — mirroring `demo-mode`'s own
"Reset demo data" affordance in shape, not code (this is a different
persistence system, deliberately not sharing `demoStoreKey`'s namespace per
epic hazard 4).

### 3. Accessibility decision (epic hazard 5)

Determine what `react-grid-layout` actually exposes to keyboard/
screen-reader users out of the box (check its own docs/issues — don't
assume). Decide and implement one of:
- If RGL's keyboard support is adequate, verify and document it.
- If not, add a non-drag fallback (e.g., a small per-tile menu with
  "move up/down/left/right" or a size-cycle action) so the feature isn't
  silently mouse-only.

Whichever is chosen, this is a real product decision — state it and why in
this PRP's own status block, not just in code comments.

### 4. Docs

Update `docs/MISSION-CONTROL.md` with a new section covering: which tiles
are customizable, that it's demo-mode-only content today (epic hazard 4 /
ground truth), the `business-os-mc-layout:<skin>` persistence key, and how
to add a new glance widget id in the future (touch `GlanceWidgetId`,
`defaultLayout` in all three skins, and the widget-registry array each
`DayAtAGlance.tsx` builds).

## Acceptance

- All three skins' customized layouts survive a `lg` → `xs` → `lg` viewport
  round-trip without an overlapping or off-grid tile.
- "Reset layout" visibly restores each skin's original arrangement.
- The accessibility decision from Detailed Changes §3 is implemented, not
  just decided.
- `docs/MISSION-CONTROL.md` updated.
- `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
  `npm run build` clean.
- The epic's own README gains a closing status block (mirroring every other
  completed epic in this repo) stating what shipped, any deviations from
  the four PRPs as written, and — honestly — that the full click-through
  (drag, resize, all three skins, both themes, both locales, mobile width,
  keyboard-only) could not be verified live in this environment, the same
  standing gap every UI epic here has recorded.
