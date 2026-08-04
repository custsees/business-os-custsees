# PRP 03 — Fan View (Details)

> **Status: ✅ COMPLETED** (shipped `35d3b23`; corrected twice afterward, see
> below)
>
> Shipped exactly as specified — `FAN_SPAN = 182°`, `R_BASE = 410`,
> `R_STEP = 214` — then deliberately widened to a 360° "compact
> constellation" by `5e02028` because the map renders in a panel, not the
> reference's full-page canvas, and nothing computed a fit-to-container
> scale on dive. That trade-off was real but only ever recorded in a commit
> message. `autonomy-map-hardening` PRP 02 (F5) fixed the actual constraint
> (`dive()`/`resetZoom()` now measure the container and fit the fan to it)
> and took 182° back once it was affordable — this PRP's original numbers are
> accurate again as written.
>
> The inverted visual encoding (requirement 3) shipped via `map-theme.ts`
> using `var(--foreground)` rather than the literal `--ivory` this PRP names
> — see the hardening epic's F1 on why `--ivory`/`--copper` were never
> supposed to exist in this codebase's token system.
>
> The staggered `--d` entrance animation (requirement 4) shipped as
> classes (`animate-in fade-in zoom-in`) that don't compile in this repo —
> no `tailwindcss-animate`-equivalent dependency — so nodes appeared
> instantly with no stagger despite `JobNodeMap` computing correct per-node
> delays. Fixed in `autonomy-map-hardening` PRP 03 with a real `@keyframes`
> (opacity-only — see that commit for why animating `transform` too would
> have broken node positioning).

## Goal
Render the `fan` state: a single department exploded into a 182° arc, displaying its full hierarchy of jobs and skills.

## Requirements
1. **Concentric Rings**: Draw faint SVG guide arcs at `R_BASE + R_STEP * {0.5, 2, 3.6}` with 6% stroke opacity.
2. **Node Layout**: Distribute job nodes across the `FAN_SPAN` (182°).
   - Space is allocated proportionally based on the number of functions/nodes.
3. **Node Rendering**:
   - Use absolute positioning with `<div>` elements.
   - Apply inverted visual encoding: `deployed` jobs get a solid `--ivory` fill, `dev` jobs get a 7% fill with an outline, and `plan` jobs get a 3% dim fill. 
   - Apply color based on the department to skill dots on the branches.
4. **Animation**: Nodes should animate in dynamically using a staggered `--d` CSS variable so the fan grows outward from the root.

## Deliverables
- `src/features/autonomy/components/map/FanView.tsx`
- `src/features/autonomy/components/map/JobNodeMap.tsx`
- Concentric guides SVG overlay component.
