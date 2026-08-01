# PRP 02 — Sky View (Constellations)

> **Status: 📝 PROPOSED**

## Goal
Render the `sky` state: a wheel of 7 department constellations arranged around a central core.

## Requirements
1. **Department Hubs**: Render 7 hubs at `R_ROOT` (radius = 310) with labels placed at radius `D` (470).
2. **Miniature Job Trees**: Each department hub should sprout a miniature representation of its job tree fanning across a 140° arc (`SPAN`). 
   - Jobs are plain white dots.
   - Skills are small colored dots (using the department's theme color).
3. **Rotation**: The hubs are rotated to face outward so their branches grow away from the center, while labels stay unrotated to remain horizontally readable.
4. **SVG Connectors**: Draw SVG spokes connecting the center to the department hubs, which rotate with the wheel.

## Deliverables
- `src/features/autonomy/components/map/SkyView.tsx`
- `src/features/autonomy/components/map/DepartmentHub.tsx`
- SVG background generator for the spokes.
