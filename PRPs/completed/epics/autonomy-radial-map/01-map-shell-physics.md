# PRP 01 — Map Shell & Physics

> **Status: ✅ COMPLETED** (shipped `2932e29`; see `autonomy-map-hardening` epic
> for correctness fixes landed afterward)
>
> `MapView.tsx` + `useMapEngine.ts` shipped as specified: `'map'` added to
> `AutonomyViewId`, the `sky`/`fan` state machine, `scaleT`/`wheelA` physics,
> `zoomStep`, `polarToCartesian` (`P(r,a)`), and wheel-rotation snapping to
> `360/N` increments. One defect shipped alongside it and is now fixed: the
> physics this PRP built (`wheelT`/`wheelA`, the snap-to-nearest logic) were
> internally consistent from day one, but no consumer actually read `wheelA`
> until `autonomy-map-hardening` PRP 02 (F4) — `DepartmentHub` computed hub
> angle from `index * W_STEP` alone, so the wheel's rotation reached the
> spokes SVG but never the hubs themselves. That epic also added a container-
> aware fit scale to `dive()`/`resetZoom()` (this PRP's `scaleT`/`scaleA` were
> otherwise hardcoded to 1) and parked the rAF physics loop when idle instead
> of ticking at 60fps for the component's whole mounted lifetime.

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
