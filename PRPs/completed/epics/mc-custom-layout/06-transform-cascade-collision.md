# PRP 06 — The real bug: an entrance animation outranking react-grid-layout's inline position

> **Status:** Done (2026-08-16). The defect that survived PRPs 01–05 and
> kept the feature visibly broken after three "fixes" had already shipped.
> Verified end-to-end in a real browser — dev **and** the production
> standalone build — across all three skins, five viewport widths, and every
> interaction the feature offers.

## The bug

Every skin runs an entrance animation on the very element react-grid-layout
positions:

```css
/* widgets/skin.css, before */
@keyframes mcRise { from { …; transform: translateY(12px) scale(0.98); … }
                    to   { …; transform: translateY(0) scale(1); … } }
[data-mc-skin='widgets'] .mc-in { animation: mcRise 0.6s var(--mc-spring) both; }
```

`.mc-in` (Widgets, HUD) / `.mc-settle` (Paper) sits on the tile root — the
same element `<GridItem>` clones with `style={{ transform: 'translate(Xpx,
Ypx)' }}`.

Per the CSS cascade, **animation-origin declarations outrank all normal
author declarations, including the inline `style` attribute** (only
`!important` author rules and transitions beat them). With
`animation-fill-mode: both`, the last keyframe stays applied *forever* after
the animation ends. So `transform: translateY(0) scale(1)` permanently
overwrote react-grid-layout's `transform: translate(545px, 184px)` on every
tile, and all six stacked at the container origin.

The tell that made it unmistakable, read off the live page: every tile's
`getBoundingClientRect()` returned an identical `x`/`y` while `width`/
`height` were all correctly different. Width and height are plain inline
styles with no keyframe competing for them, so they landed; the transform
did not. That is exactly the "differently-sized cards piled on one spot"
the owner's screenshots showed.

**Why PRP 05 missed it:** it verified the `style` *attribute* and stopped
there. The attribute was correct the whole time. Only `getComputedStyle`
reveals the override — `transform: matrix(1, 0, 0, 1, 0, 0)` on a tile whose
inline style says `translate(818px, 184px)`.

## The fix (two halves, both needed)

**1. `positionStrategy={absoluteStrategy}`** (`GlanceGrid.tsx`).
react-grid-layout v2 ships this as a first-class, documented alternative
("Use this when CSS transforms cause issues") exported from
`react-grid-layout/core`. It positions via `top`/`left` instead of
`transform`, so nothing the skins animate can collide with it. The
library's own `styles.css` already transitions `left, top, width, height`
for exactly this mode.

**2. Entrance keyframes animate `translate`/`scale`, not `transform`**
(all three `skin.css`). The individual transform properties *compose with*
`transform` rather than replacing it, so the motion is pixel-identical while
leaving `transform` free.

Half 2 is not redundant with half 1. Without it, `fill-mode: both` still
pins `transform` at animation priority forever, which silently killed every
`transform` rule below it — including `.mc-w:hover`'s lift and, more
importantly, `.mc-w.react-draggable-dragging`'s lift, the direct visual
feedback for the interaction this whole epic exists to provide. Those rules
had never once run. They do now (measured: `matrix(1, 0, 0, 1, 0, -2)` on
hover).

Choosing `absoluteStrategy` over "keyframe longhands alone" also avoids a
subtler problem: the individual properties apply in the order `translate` →
`rotate` → `scale` → `transform`, so a `scale` longhand multiplies
`transform`'s translation. Keeping react-grid-layout on `top`/`left` means
the drag lift's `scale(1.015)` scales the tile in place instead of dragging
it away from the cursor.

**3. `isDefaultArrangement` + a `persist()` helper** (`store.ts`,
`GlanceGrid.tsx`). Found while testing the reset control: `onLayoutChange`
fires for *any* change to the layouts prop, including the programmatic one
"Reset layout" itself causes — so reset cleared `localStorage` and then
re-wrote a copy of the default a tick later, leaving the Reset button on
screen permanently and the key never actually cleared. Fixed declaratively:
an arrangement identical to the default is not a customization, so it
clears the key instead of writing one. Compares only `i/x/y/w/h`, ignoring
the `moved`/`static` bookkeeping react-grid-layout adds to touched items
(which is why a plain deep-equal will not do). The load path uses the same
rule, so a stale default-equal key self-heals. 7 new unit tests.

## Verification — what was actually exercised in a browser

Headless Chromium over CDP with a real authenticated owner session,
trusted `Input.dispatchMouseEvent` for pointer work (not synthetic
`dispatchEvent`):

| Check | Result |
|---|---|
| Tile positions, all 3 skins | 6/5/5 tiles, **0 overlaps**, 0 container overflow |
| Pointer drag by the grip | moves, reflows neighbours, persists |
| Pointer resize by the SE handle | resizes, pushes neighbours, persists |
| Persistence across a full reload | survives |
| Keyboard controls (←→↑↓−+) | move + grow verified; a blocked "up" into an occupied cell is a correct no-op |
| "Reset layout" | clears storage, hides its own button, restores defaults |
| Hover lift / grip / controls / resize handle reveal | all apply (were dead before) |
| Widths 1500 / 1250 / 1150 / 1100 / 980 / 900 / 820 / 700 / 640 / 480 / 390 | 0 overlaps at every width, columns reflow 4 → 2 → 1 |
| Production build (`node .next/standalone/server.js`) | identical positions; drag + resize re-verified there |
| Minified keyframes in `.next/static/chunks/*.css` | `translate`/`scale` longhands preserved — the minifier does **not** merge them back into a `transform` shorthand |

That last row was a specific risk worth checking: had the CSS minifier
"optimized" the longhands into a shorthand, the bug would have reappeared
in production only, with dev working fine.

Plus the standing gates: `npx tsc --noEmit`, `npx vitest run` (899 tests,
103 files), `npm run i18n:lint`, `npm run build` — all green.

## What is still not verified

- Both **themes** and both **locales** were not swept; this round tested the
  dark theme in English. The fix is structural (cascade priority and a
  positioning strategy), so it is theme- and locale-independent, but that is
  reasoning, not observation.
- **Touch** drag/resize (the CDP input was `pointerType: 'mouse'`).
- The **Tauri desktop** build of this surface.

## The lesson worth keeping

This epic's own Verification section said "no live browser click-through is
available in this environment (the standing gap every UI epic in this repo
has recorded)". That claim was false, and believing it is what let a
completely non-functional feature ship as Done with four green PRPs behind
it. A headless browser is reachable from here over CDP with about 120 lines
of plain Node and no extra dependency; authenticating one against this app
takes a server-side `verifyOtp` and one cookie. For anything whose
acceptance criterion is "the user can drag it", a build that compiles is
not evidence.
