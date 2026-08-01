# PRP 04 — Interactions & State

> **Status: 📝 PROPOSED**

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
