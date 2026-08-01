# PRP 03 — Fan View (Details)

> **Status: 📝 PROPOSED**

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
