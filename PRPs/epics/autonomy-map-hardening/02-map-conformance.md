# PRP 02 — Map physics & layout conformance

> **Status: ✅ COMPLETED** (branch `epic/autonomy-map-hardening-prp-02`, stacked on PRP 01, PR pending review)
>
> Closes findings **F4**–**F9** from the epic README.
>
> Implemented largely as specified, across 4 phases, with two things worth
> recording:
>
> - **§2 (fan span)** did not open with "set it back to 182°" as first
>   drafted. The 360° span was a deliberate, reasoned trade-off (`5e02028`)
>   forced by `dive()` having no fit-to-content step — reverting the span
>   without fixing that first would have reproduced the same overflow the
>   360° change was working around. Fixed the constraint (§1: `dive()`/
>   `resetZoom()` now compute a scale from the container's measured size and
>   the fan's fixed maximum extent) *before* choosing the span, and 182° won
>   on its own merits once the constraint was gone — matching the spec, PRP
>   03, and D2.
> - **Phase 4 surfaced a bug outside F7/F8's literal wording**: dragging the
>   sky wheel (and the trackpad-swipe path in `onWheel`) keeps `wheelT` and
>   `wheelA` in lockstep with no `setRenderTick` call, so nothing forced a
>   re-render to reflect the rotation while dragging — found while auditing
>   every physics mutator for F8's wake-on-interaction fix. Fixed alongside
>   it rather than filed separately, since it's the same file, the same
>   audit, and leaving a "wheel-drag doesn't visibly rotate" bug in place
>   while already elbow-deep in this exact function would have been
>   negligent.
>
> One §2 requirement was intentionally not built as literally specified:
> rather than showing job names "on hover and selection only" via a
> hover-triggered reveal *or* laying labels out radially (the PRP's either/or),
> the shipped fix is the hover option — `JobNodeMap`'s always-visible label
> is now `opacity-0 group-hover:opacity-100`, visible on hover or when
> `isSelected`. Chosen because it matches the reference spec's own behavior
> (§5: `.node.selected` gets the persistent label) and required no new
> layout math, unlike the radial-labels alternative.

## Goal

Make the shipped radial map the map its own PRPs describe: a wheel that
rotates, a fan that spans 182°, one honest job count across both states, and a
render loop that doesn't fight React.

Reference for every constant below:
`docs/skilltree-reference/skilltree-reference/skilltree_map_rebuild_spec.md` §3.

## 1. The wheel must rotate (F4)

**Now:** `DepartmentHub.tsx:74` is `const deg = index * W_STEP`. `wheelA` never
reaches the hubs — `SkyView.tsx:34-40` translates the container so the focused
hub lands on (0,0), and hands `wheelA` to `Spokes` alone, which rotates its own
SVG by it. The two share a parent transform but not the rotation, so they align
only at `wheelA === 0` and drift apart on every drag or chevron press.

Unlike §2 below, this is a plain bug with no trade-off behind it: `git show
d94838c` (the original PRP 02 commit) already reads `const deg = index * W_STEP`,
so `wheelA` never reached the hubs at any point. `b3d4863` and `b40cb43` then
patched the resulting navigation breakage by translating the container from
`focusedIdx`. Expect to **delete both workarounds** as part of this fix, not
build on them.

**Requirements**

1. Pass `wheelA` into `DepartmentHub` and compute `deg = wheelA + index * W_STEP`,
   per the spec's `layoutWheel()`. Hubs, their labels, and the spokes then share
   one angle by construction.
2. Drop the compensating container translate in `SkyView`. With the wheel
   rotating, "focused" is whichever hub the wheel angle puts at the bottom — that
   is what `wheelT`'s `W_STEP` snapping already computes.
3. Keep the spec's transform split: rotation on the constellation wrapper, scale
   on an inner element (§6 — "keeping rotate and scale on different elements
   avoids fighting a single composed matrix").
4. `useMapEngine.stepWheel` and `onPointerUp`'s snap already maintain
   `wheelT`/`focusedIdx` consistently. Verify they still agree once the hubs
   read `wheelA`, especially the modulo in `onPointerUp` (`useMapEngine.ts:171`)
   for negative angles.

**Acceptance:** dragging the sky spins hubs, labels, and spokes as one rigid
body; releasing eases to the nearest department with the spokes still pointing
at the hubs; the chevrons advance one department per press with no jump.

## 2. Settle the fan span, constraint first (F5)

**Read the history before touching this.** PRP 03 (`35d3b23`) shipped
`FAN_SPAN = 182°`, `R_BASE = 410`, `R_STEP = 214` exactly per spec. `5e02028`
deliberately replaced it — *"redesign fan view to 360-degree compact
constellation so all job nodes fit inside screen bounds"* — because the map
renders in a `min-h-[500px]` panel, not the reference's full-page canvas, and
`dive()` has no fit-to-content step. That trade-off was never written into PRP 03
or the epic's D2, which is the actual defect.

**Do not open with "set it back to 182".** Fix the constraint that forced the
change, then choose the span with the constraint gone.

**Requirements, in this order**

1. **Fit on entry — the root cause.** `dive()` (`useMapEngine.ts:71-80`)
   hardcodes `scaleT = 1`. Compute the initial scale from the container size and
   the outermost node radius so any department frames itself on dive, at any
   span. This is what `5e02028` was working around.
2. **Crowding, which is real at either span.** Node bodies are 74px and every
   node carries an always-visible `w-44` (176px) name label
   (`JobNodeMap.tsx:136`); Sales already sits at ≈64px of arc per node at r=265.
   Halving the span doubles the overlap. Either show the name on hover and
   selection only (what the reference does — spec §5, `.node.selected`) or lay
   labels out radially. Pick one, record it.
3. **Then choose the span.** With 1 and 2 done, 182° is affordable and matches
   the spec, the PRP and D2 — take it unless the rendered result argues
   otherwise. If 360° still wins, that is a legitimate outcome: amend PRP 03 and
   the epic's D2 to say so and why, so the next reader isn't misled the way this
   epic's first draft was.
4. **Radii follow the span.** At 182°, rings at `R_BASE + R_STEP × n`
   (`R_BASE = 410`, `R_STEP = 214`), guide arcs at `× {0.5, 2, 3.6}`, 6% stroke
   opacity. If the panel still makes those impractical after req. 1, scale them
   by one named constant with a comment — do not scatter magic numbers.
5. **Delete `RINGS` and `R_LABEL`** (`FanView.tsx:17-18`). Introduced and used by
   `5e02028`, orphaned by `94027ff`'s fractal rework; the guide arcs now use a
   separate literal `[165, 265, 325]`.

**Acceptance:** diving into any of the 7 departments frames every node inside the
viewport at rest, with no two name labels overlapping at default zoom — and the
span in the code matches the span in PRP 03.

## 3. One presentation filter (F6)

**Now:** `SkyView.tsx:28` filters `{ presentation: 'staged' }` (137 jobs);
`FanView.tsx:33` passes no filter (165 — always-on included). Sales shows 22
dots in the sky and 26 nodes in the fan.

The reference (§13) drops always-on jobs from the map entirely and flags the
choice as one to make deliberately. The board already renders them separately in
`AlwaysOnBand`.

**Requirements**

1. Pick one rule for the whole map and apply it in both states. Recommended:
   `presentation: 'staged'`, matching the sky, the reference, and the fact that
   always-on jobs carry empty `ladder` / `how_to_run` / `replaces` by catalog
   invariant — there is no ladder to show them climbing.
2. If always-on jobs stay, they need a distinct treatment (an outer ring or a
   separate list, per the spec) and `JobDrawer` must handle their empty fields on
   this surface.
3. Record the choice in `docs/AUTONOMY-MAP.md` (PRP 03 of this epic).

**Acceptance:** the dot count in a department's constellation equals the node
count after diving into it, for all 7 departments.

## 4. The centre is a job, not decoration (F4, cont.)

Spec §7: the wheel's centre is **Company Knowledge Base** — a real, clickable
job that every department's `BUILDS ON` chain terminates at. Today it is two
bare circles in `Spokes.tsx:40-41` with no label, no hit area, and (until PRP 01
lands) a black fill.

**Requirements**

1. Give the core a label and a hit target.
2. If the catalog has a corresponding job, clicking it opens `JobDrawer` like any
   other node. If it does not, render it as a static labelled anchor — do not
   invent a catalog entry (D4: no catalog changes).

## 5. Stop the hydration mismatch (F7)

**Now:** `Ambience.tsx:15-26` calls `Math.random()` inside `useMemo`, which runs
during the server render of this client component. Server and client coordinates
differ on every star, so the whole field hydrates mismatched.

**Requirements**

1. Generate stars only after mount (`useEffect` + state), or render nothing
   server-side, or seed a deterministic PRNG. Any of the three; the first is
   simplest and the field is decorative.
2. `Ambience` returns `null` under `LOWFX` and also reads the media query with a
   hand-rolled `matchMedia` effect while `Spokes.tsx:18` uses the SSR-safe
   `useMediaQuery` hook. Use `useMediaQuery` in both.
3. Move the `<style>{keyframes}</style>` block (`Ambience.tsx:45-50`) into
   `globals.css` — it currently re-injects on every mount.

**Acceptance:** loading `/autonomia?view=map` produces zero hydration warnings in
the console.

## 6. Stop thrashing the wheel listener (F8)

**Now:** `MapView.tsx:28-39` depends on `[engine]`; `useMapEngine` returns a new
object literal every render and its rAF loop calls `setRenderTick` on every
animating frame. The native `wheel` listener is removed and re-added ~60×/s
during motion. The rAF loop also re-schedules forever, even when every spring
has settled.

**Requirements**

1. Depend on the stable `onWheel` callback rather than the whole `engine` object,
   or attach via a ref. `onWheel` is already a `useCallback` — the object wrapper
   is what churns.
2. Park the rAF loop when nothing is animating and restart it on interaction,
   instead of `requestAnimationFrame(loop)` unconditionally.
3. `MapView.tsx:32-34` casts a native `WheelEvent` to `React.WheelEvent` and
   calls `preventDefault()` in both the wrapper and `onWheel`. Take a native
   `WheelEvent` and drop the cast.

**Acceptance:** with the map idle, a performance profile shows no repeated
`addEventListener` calls and no per-frame React renders.

## 7. Centre the mini job dots (F9)

**Now:** `DepartmentHub.tsx:157-161` has `-translate-x-1/2 -translate-y-1/2` in
`className` and `transform: translate(${jx}px, ${jy}px)` in `style`. The inline
transform replaces the class transform entirely, so each 9px dot sits 4.5px down
and right of the SVG line endpoint that should meet its centre.

**Requirement:** fold the centering into the inline transform —
`translate(calc(${jx}px - 50%), calc(${jy}px - 50%))` — the pattern the label at
line 184 already uses correctly. Audit the file's other absolutely-positioned
nodes for the same class-vs-inline collision.

## Deliverables

- `src/features/autonomy/components/map/useMapEngine.ts` — parked rAF loop, fit-on-dive.
- `src/features/autonomy/components/map/SkyView.tsx`, `DepartmentHub.tsx` — `wheelA` on the hubs, no compensating translate, centered dots.
- `src/features/autonomy/components/map/FanView.tsx` — 182° span, spec radii, dead constants gone, presentation filter aligned.
- `src/features/autonomy/components/map/JobNodeMap.tsx` — label strategy, real stagger keyframe (the `animate-in` utilities it currently relies on compile to nothing — see the epic README's out-of-scope note).
- `src/features/autonomy/components/map/Spokes.tsx` — knowledge-base core.
- `src/features/autonomy/components/map/Ambience.tsx` — no render-time randomness.
- `src/features/autonomy/components/map/MapView.tsx` — stable listener.
