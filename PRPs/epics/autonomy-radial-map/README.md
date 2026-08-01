# Epic: Autonomy MAP View (`autonomy-radial-map`)

## Goal
Implement the two-state zoomable polar coordinate MAP view for `/autonomia`. This replicates the exact physics and layout of the original source's map while adopting our internal design system and color tokens.

The original implementation used DOM + SVG (no `<canvas>`). We preserve this to maintain native CSS transitions, DOM accessibility, and hit-testing on the nodes.

## Reference Material
- **Spec:** `docs/skilltree-reference/skilltree-reference/skilltree_map_rebuild_spec.md`
- **Visuals:** `docs/skilltree-reference/skilltree-reference/screenshots-map/`

## Fixed Decisions
- **D1: DOM + SVG**: We adhere to the original architecture, utilizing absolutely positioned `<div>` elements for nodes and `<path>` for connectors, driven by CSS transitions.
- **D2: Two-State Machine**: We strictly implement the `sky` (all departments wheel) and `fan` (182° focused arc) states with continuous scroll-to-zoom logic.
- **D3: Inverted Visual Encoding**: In contrast to the CHART view, the MAP view encodes autonomy levels in **fill weight** (solid = deployed, outline = dev, dim = manual). Color designates department, not automation state.
- **D4: Mobile Ambience**: `LOWFX` mode must be honored on mobile viewports to disable expensive CSS background stars and animations.

## PRPs in Order

| # | PRP | Status | Goal |
|---|---|---|---|
| 01 | [Map Shell & Physics](01-map-shell-physics.md) | ⏳ Not started | Polar coordinate engine, zoom state machine (`sky` ↔ `fan`), continuous scroll integration. |
| 02 | [Sky View (Constellations)](02-sky-view.md) | ⏳ Not started | Render the 7 department hub constellations at the `R_ROOT` ring with correct CSS rotations. |
| 03 | [Fan View (Details)](03-fan-view.md) | ⏳ Not started | Explode a department into a 182° fan, allocating arc widths by function and plotting job nodes and skill dots. |
| 04 | [Interactions & State](04-node-interactions.md) | ⏳ Not started | `.node.selected` state, overlaying the `JobDrawer`, fading unselected items, fleet linkage visibility. |
