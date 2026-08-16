# PRP 03: HUD skin integration

> **Epic:** Mission Control Custom Layout (`mc-custom-layout`)
> **Status:** Done (2026-08-15). Shipped as written. Confirmed (didn't
> assume) that `.mc-tile--anchor` was doing two unrelated jobs at once —
> `grid-column: span 2; grid-row: span 2` (layout) plus a red glow
> border/box-shadow (purely visual) — so the layout half moved into
> `HUD_DEFAULT_LAYOUT`'s `x/y/w/h` and the `anchor` prop now drives only the
> glow. HUD's own breakpoints (980px/480px) and column counts (4/2/1)
> already matched `<GlanceGrid>`'s defaults exactly, so this skin passes
> neither `breakpoints` nor `cols` — unlike Paper (PRP 02), which needed
> both. `.mc-tile-head` used `justify-content: space-between` across
> exactly two children (title, count-badge); adding the drag grip as a
> third child would have broken that into an uneven three-way split, so
> count-badge and the grip are now grouped under one `.mc-tile-trailing`
> wrapper instead, preserving the original two-ended layout. Verified:
> `npx tsc --noEmit`, `npx vitest run` (874/874), `npm run i18n:lint`,
> `npm run build` all clean; grepped for leftover `mc-bento`/`mc-tile-anchor`
> span references — none outside a doc comment. Not verified here: the
> actual drag/resize feel and restyled chrome in a real browser, same
> standing gap as PRP 01/02.
> **Dependencies:** PRP 01 (`<GlanceGrid>`, the persistence contract).
> **Branch:** `feat/mc-layout-hud`, from `main` after PRP 01. Independent of
> PRP 02 — either order is fine.
> **Ships:** HUD's Day-at-a-Glance bento converted from its anchor-tile
> layout to `<GlanceGrid>`, restyled in HUD's own glass-panel visual
> language.

---

## Goal

The third and last skin integration — closes out the three-skins decision
(epic fixed decision 2).

## Ground truth (verified 2026-08-16)

- `skins/hud/DayAtAGlance.tsx` renders five `<Tile>`s; priorities gets
  `anchor` (a `.mc-tile--anchor` modifier — larger, red glow ring via CSS),
  the other four are uniform. Simpler than Paper's named-area system: check
  `skin.css` for exactly how `.mc-bento`/`.mc-tile--anchor` size the anchor
  tile (span-based or fixed dimensions) before assuming it maps 1:1 onto
  `<GlanceGrid>`'s coordinate model — confirm, don't assume it's the same
  mechanism Widgets used.
- HUD's `Tile` component (`DayAtAGlance.tsx:22-48`) takes an `anchor?:
  boolean` prop — once `<GlanceGrid>` owns sizing via `w`/`h`, this prop's
  SIZE-related effect (if any) becomes redundant; keep it only if it still
  drives a purely visual distinction (the glow ring) independent of
  dimensions, drop it if it was doing both jobs.

## Detailed changes

1. Build `HUD_DEFAULT_LAYOUT: GlanceLayout` reproducing today's arrangement
   (priorities larger/anchored, the rest uniform) across all three
   breakpoints.
2. Replace `DayAtAGlance.tsx`'s `.mc-bento` JSX with `<GlanceGrid skin="hud"
   defaultLayout={HUD_DEFAULT_LAYOUT} widgets={[...]} />`.
3. Remove now-dead anchor-sizing CSS if `<GlanceGrid>` fully subsumes it;
   keep only what's still doing genuinely visual (non-layout) work.
4. Restyle resize/drag chrome to HUD's language: glass blur, glow accents on
   hover/drag, mono-label drag handle consistent with the rest of this
   skin's `.cc-*`-derived system (see `skin.css`'s own header comment on
   that lineage).

## Acceptance

- HUD + demo on renders identically to before this PRP on first load.
- No orphaned anchor-sizing CSS left unreachable after this lands.
- Same persistence/fallback tests as PRP 01/02, scoped to `'hud'`.
- `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
  `npm run build` clean.
- Same standing gap as PRP 01/02: no live browser to verify the actual
  drag/resize feel or the restyled chrome.
