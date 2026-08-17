# PRP 02: Paper skin integration

> **Epic:** Mission Control Custom Layout (`mc-custom-layout`)
> **Status:** Done (2026-08-15). Shipped as written, plus two real findings
> PRP 01's own `<GlanceGrid>` had to absorb: (1) Paper's `skin.css` uses
> **1000px/560px** breakpoints, not Widgets' 980px/480px — `GlanceGrid`
> gained `breakpoints`/`cols` props (both already had the right shape for
> this, `cols` existed from PRP 01) rather than hardcoding one skin's
> cutoffs for all three. (2) `.mc-tile-priorities .mc-chip-row-title`
> bumped the priorities tile's font size off the same `areaClass` that grid
> placement used — removing that class for grid purposes would have
> silently killed a real, deliberate typographic distinction. Decoupled it
> into its own `emphasis` prop / `.mc-tile--emphasis` modifier, unrelated to
> layout. `PAPER_DEFAULT_LAYOUT` reproduces the old `grid-template-areas`
> shape exactly at all 3 breakpoints (6-col desktop / 2-col tablet / 1-col
> mobile), read from the actual CSS, not guessed. Verified: `npx tsc
> --noEmit`, `npx vitest run` (874/874), `npm run i18n:lint`, `npm run
> build` all clean; grepped `skin.css` for any leftover `mc-tile-priorities`/
> `mc-tile-reply`/`mc-bento` reference — none outside a doc comment. Not
> verified here: the actual drag/resize feel and restyled chrome in a real
> browser, the same standing gap as PRP 01.
> **Dependencies:** PRP 01 (`<GlanceGrid>`, the persistence contract).
> **Branch:** `feat/mc-layout-paper`, from `main` after PRP 01.
> **Ships:** Paper's Day-at-a-Glance bento converted from a hardcoded
> `grid-template-areas` layout to `<GlanceGrid>`, restyled in Paper's own
> acrylic-slab visual language.

---

## Goal

Prove `<GlanceGrid>` generalizes to a skin whose CURRENT layout is
irregular by design (priorities 4×2, schedule 2×2, the rest 2×1) — not just
Widgets' already-uniform grid.

## Ground truth (verified 2026-08-16)

- `skins/paper/DayAtAGlance.tsx` renders five `<Tile>`s, each carrying an
  `areaClass` prop (`mc-tile-priorities`, `mc-tile-reply`, etc.) that maps
  to `skin.css:267-279`'s `grid-template-areas` — the SHAPE is hardcoded in
  CSS via named areas, not spans, which is a different mechanism than
  Widgets' `grid-column: span N`. `<GlanceGrid>`'s `x/y/w/h` coordinate
  model (PRP 01) can express the same irregular arrangement, but the CSS
  itself (the `grid-template-areas` block and the five `.mc-tile-*` rules)
  becomes dead code once this lands and must be removed, not left orphaned.
- Paper's `Tile` component (`DayAtAGlance.tsx:21-45`) already renders
  correctly-styled content — only its OUTER wrapper changes (from a plain
  `<section className="mc-slab mc-tile mc-settle {areaClass}">` to
  whatever `<GlanceGrid>`'s per-item wrapper requires).
- Paper's own responsive overrides already exist at `skin.css:466-475`
  (tablet: 2-column condensed areas; mobile: single column stack) — these
  become `<GlanceGrid>`'s `sm`/`xs` default layouts (epic hazard 3), not
  separate CSS media queries once RGL owns breakpoint-scoped layout.

## Detailed changes

1. Build `PAPER_DEFAULT_LAYOUT: GlanceLayout` reproducing today's exact
   arrangement (priorities 4×2 top, schedule 2×2, reply/waiting/deadlines
   2×1 each) across all three breakpoints, using the current
   `skin.css:466-475` overrides as the `sm`/`xs` starting points.
2. Replace `DayAtAGlance.tsx`'s `.mc-bento` JSX with
   `<GlanceGrid skin="paper" defaultLayout={PAPER_DEFAULT_LAYOUT} widgets={[...]} />`.
3. Remove the now-dead `grid-template-areas`/`.mc-tile-priorities` etc.
   rules from `skin.css` — don't leave unreachable CSS behind.
4. Restyle `react-grid-layout`'s resize/drag chrome to Paper's language:
   the existing `.mc-slab`/`--mc-edge` acrylic treatment, a drag handle that
   reads as "paper," not a generic gray bar.

## Acceptance

- Paper + demo on renders identically to before this PRP on first load.
- `skin.css` contains no orphaned `grid-template-areas`/`.mc-tile-priorities`-
  style rules after this lands (grep-verified, not just visually assumed).
- Same persistence/fallback tests as PRP 01, scoped to `'paper'`.
- `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
  `npm run build` clean.
- Same standing gap as PRP 01: no live browser to verify the actual
  drag/resize feel or the restyled chrome.
