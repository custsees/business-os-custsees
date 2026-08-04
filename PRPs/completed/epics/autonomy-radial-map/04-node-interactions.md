# PRP 04 — Interactions & State

> **Status: ✅ COMPLETED** (shipped `f627551`)
>
> Shipped as specified: `.node.selected` focus + fading (`isFaded`), skill
> dots sprouting from the selected job, `JobDrawer` overlaid with the map
> dimmed behind it, and `LOWFX` disabling stars/`animateMotion` below 700px
> (via `useMediaQuery`, SSR-safe). One implementation detail differs from the
> letter of requirement 1: the "pseudo-element rings" around a selected node
> are a layered `box-shadow` (`0 0 0 4px var(--background), 0 0 0 6px
> {departmentColor}, ...`), not literal `::before`/`::after` elements — same
> visual result, different CSS technique, not a gap.
>
> `autonomy-map-hardening` PRP 02 made the persistent name label hover-only
> for *unselected* nodes (137+ nodes with 176px-wide always-on labels
> overlapped regardless of node spacing) — the *selected* label this PRP
> asks for is unaffected and still shows permanently, so that change brings
> the code closer to this PRP's literal wording, not further from it.

## Goal
Implement node interactions in the `fan` view: selection states, fading unselected items, and bridging to the `JobDrawer` for fleet linkage.

## Requirements
1. **Selection State (`.node.selected`)**:
   - Clicking a node focuses it.
   - Adds pseudo-element rings and a persistent name label.
   - Causes the selected job's skills to sprout labeled child dots.
   - Applies a `.faded` class to all other non-selected nodes on the map.
2. **Drawer Integration**:
   - Selecting a node opens the `JobDrawer` (from the core autonomy epic) overlayed on top of the map.
   - Ensure the map is dimmed or pushed back in `z-index` so the drawer traps focus properly.
3. **Ambience Toggle**:
   - Implement the `LOWFX` flag to disable background stars and particle `<animateMotion>` on viewport widths < 700px.

## Deliverables
- Extend `JobNodeMap.tsx` with selection click handlers and `.faded` state logic.
- Hook into the existing `useAutonomyParams` or local state to drive the `JobDrawer`.
