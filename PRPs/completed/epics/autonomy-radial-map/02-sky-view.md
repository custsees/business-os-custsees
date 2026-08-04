# PRP 02 — Sky View (Constellations)

> **Status: ✅ COMPLETED** (shipped `d94838c`; see `autonomy-map-hardening`
> epic for a correctness fix landed afterward)
>
> Shipped with 3 deliberate deviations from this PRP's own numbers, none
> recorded here until now — later commits (`3212543` "4 distinct non-
> overlapping orbital zones", `f996cc3` "labels 100% visible on screen",
> `0e8b11e` "unified fractal mandala") changed them for real layout reasons
> (crowding, label overflow) without updating this PRP:
>
> - `SPAN` (mini-tree job fan) is 110°, not the 140° specified above.
> - `D` (label ring radius) is 410, not 470.
> - Constellation branches point **inward** toward the center, the opposite
>   of requirement 3's "rotated to face outward so their branches grow away
>   from the center" (and of the reference spec §3).
>
> Per `autonomy-map-hardening`'s own decision on this class of gap: these are
> considered trade-offs, not bugs, and weren't reverted — only documented.
> Revisit only with a specific reason, not because this PRP disagrees.
>
> The one correctness fix: hub rotation didn't reach the hubs at all until
> `autonomy-map-hardening` PRP 02 (F4) — see PRP 01's status block for the
> root cause.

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
