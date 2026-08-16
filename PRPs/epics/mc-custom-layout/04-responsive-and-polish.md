# PRP 04: Responsive layouts, reset UI, accessibility, docs

> **Epic:** Mission Control Custom Layout (`mc-custom-layout`)
> **Status:** Not started.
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
