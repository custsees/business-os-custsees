# PRP 01 — Map Shell & Physics

> **Status: 📝 PROPOSED**

## Goal
Implement the core polar coordinate layout engine, the wheel spring physics, and the zoom-to-dive state machine for the radial MAP view. This establishes the invisible skeleton of the view before drawing the actual nodes.

## Requirements
1. **Container & Shell**: Add a `MapView.tsx` component that mounts when `view === 'map'` in `/autonomia`. 
   *(Note: Add 'map' to `AutonomyViewId` and `AUTONOMY_VIEW_IDS` in `src/features/autonomy/types/index.ts`).*
2. **State Machine**: 
   - State should be either `'sky'` (the full overview) or `'fan'` (focused on one department).
   - Variables for `scaleT` (zoom level) and `wheelA` (wheel angle).
   - A `zoomStep(dir)` function that handles scrolling: 
     - If in `'sky'` and scrolling in, dive into the centered department.
     - If in `'fan'` and scrolling out past `0.43x`, rise back to `'sky'`.
3. **Polar Layout Engine**:
   - Helper function `P(r, a)` to convert radius and angle to `[x, y]` coordinates.
   - Wheel rotation logic that snaps to `360 / N` increments.

## Deliverables
- `src/features/autonomy/components/map/MapView.tsx`
- `src/features/autonomy/components/map/MapEngine.ts` (helper functions for polar math and zoom state)
