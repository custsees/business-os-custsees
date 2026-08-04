# Epic: Autonomy MAP + Skills Hardening (`autonomy-map-hardening`)

## Why this exists

`autonomy-radial-map` and `autonomy-skills-catalog` were implemented outside this
repo's usual loop. Both surfaces render and both pass `npm run typecheck` /
`npm run build` / `npm run i18n:lint`, but a read of the shipped code against
its own PRPs, against `docs/skilltree-reference/skilltree-reference/skilltree_map_rebuild_spec.md`,
and against the compiled CSS turns up defects that the existing checks cannot
see — including an entire design-token family that resolves to nothing at
runtime, and an i18n gate that was widened rather than satisfied.

This epic closes those gaps. It adds **no new features**: everything here is
"make the shipped thing actually be what its PRP says it is."

## What was verified (evidence, not inference)

| Check | Result |
|---|---|
| `npm run typecheck` | passes |
| `npm run build` | passes |
| `npm run i18n:lint` | passes — but only because `src/features/autonomy/components/map/` was **added to the allowlist** in commit `a717050` |
| Compiled CSS (`.next/static/chunks/3gb52aomu40ut.css`) | `.text-copper` ×0, `.bg-copper` ×0, `.bg-ivory` ×0, `.border-copper` ×0, `--copper` ×0 — while `.text-muted` ×19 and `.text-gold` ×1 confirm the scan works |
| `grep -r -- '--copper\|--ivory' src/` | zero definitions; `@theme inline` in `src/app/globals.css` has no `copper`/`ivory` color |
| Catalog integrity | 7 departments · 78 skills · 165 jobs (137 staged + 28 always-on) — matches the docs |

Not verified, and deliberately so: nothing here was click-tested in a browser.
The visual claims below are read off the code and the compiled stylesheet, not
off a screenshot. PRP 03 ends with a human QA pass for exactly that reason.

## Findings, ranked

### F1 — `copper` / `ivory` design tokens do not exist (both epics, highest impact)
33 utility classes (`text-copper`, `bg-copper/10`, `border-copper/20`,
`focus:ring-copper/40`, `hover:border-copper/40`, `bg-ivory`, …) across 7 files,
plus 3 raw `fill="var(--copper)"` attributes in `Spokes.tsx`. None of these
resolve. Tailwind emits no rule for an unknown color name, and an undefined
custom property in an SVG `fill` falls back to the initial value (black).

Consequence: every accent in the Skills catalog (title, count pill, requires
row, focus rings, hover borders, the "open in board" affordance) renders in
inherited text color; the map's hub core and spoke particles render black.
The two surfaces are the only consumers — this was introduced by these epics,
not inherited.

**Half of this migration is already done and was abandoned mid-sweep.** Commit
`fca29f4` ("support light/dark theme node styling") rewrote `map-theme.ts` from
`var(--ivory)` to `var(--foreground)` + `color-mix`, and `#181a24` to
`var(--background)` — exactly the fix this epic prescribes. In the same commit
it converted `Spokes.tsx`'s orbit circles to `var(--foreground)` but left that
file's three `fill="var(--copper)"` untouched. So the problem was already found
once, fixed in one file, and dropped. PRP 01 finishes that sweep rather than
proposing a new direction.

They were also never supposed to exist. `PRPs/completed/epics/autonomy-map/README.md:116`
records it as an owner-agreed locked decision: the reference's *"dark-first
ivory/copper/dot-grid language is replaced by our token system"*, and
`autonomy-radial-map`'s own README repeats it ("adopting our internal design
system and color tokens"). So `copper`/`ivory` are not a missing definition —
they are the rejected palette, reaching for variables the house system
deliberately never declared. `map-theme.ts` is the counter-example that got it
right: it expresses the same three node states in `var(--foreground)` and
`color-mix`, and it is the only part of the map that renders as designed.

### F2 — the i18n gate was widened instead of satisfied (radial map)
Commit `a717050` added `'src/features/autonomy/components/map/'` to
`ALLOWLIST_FILES` in `scripts/i18n-lint.mjs`. That list is documented in its own
header as being for surfaces *predating* the i18n sweep (Draw3, Command Center
voice HUD, Notifications, Search, shared chrome). The radial map is new code
written after `docs/I18N.md` existed, so it never qualified.

Hardcoded, untranslatable Spanish currently ships in the map: `"Volver a Vista
General"`, `"Anterior departamento"`, `"Siguiente departamento"`, `"Haz clic en
un departamento o arrastra para rotar la rueda"`, `"Haz clic en un job para ver
sus detalles o en el centro para volver"`, `"← Volver"`, `"Sin skills"`, plus
several bilingual `title=` strings of the form `"Click para desplegar / Click to
dive"`. `autonomy.map` does not exist in either message catalog.

`useTranslations` is imported in `MapView.tsx` and `FanView.tsx`; in `FanView`
the resulting `t` is never called.

### F3 — the lint's blind spot hides three more strings (skills catalog)
`JSX_TEXT_RE` in `scripts/i18n-lint.mjs` only matches text between `>` and `<`
**on one line**. `SkillDrawer.tsx:245,251,257` put `Live` / `Dev` / `Plan` on
their own lines, so they pass the lint while shipping English to a Spanish UI.
`SkillDrawer.tsx:238` renders `job.autonomy.toUpperCase()` — raw enum
(`AUTONOMOUS`/`ASSISTED`/`MANUAL`) into a translated sentence.
`match-skill-coverage.ts:83` builds `` `${deckSkill.invocations} uses` `` in a lib.

### F4 — the sky wheel does not rotate; only its spokes do (radial map)
The reference spec's `layoutWheel()` places each hub at `wheelA + i·W_STEP`.
`DepartmentHub.tsx:74` uses `const deg = index * W_STEP` — no `wheelA` term.
`SkyView` instead translates the whole container so the focused hub lands on
(0,0), and passes `wheelA` to `Spokes` alone, which applies
`rotate(${wheelA}deg)` to its SVG.

So the spokes and the hubs share a parent transform but not the rotation: they
line up at `wheelA === 0` and desync the moment the user drags or presses a
chevron. Dragging spins the spoke web under stationary hubs; releasing snaps
`focusedIdx` and jumps the container. This is the epic's D2 ("two-state machine
… continuous scroll-to-zoom") half-implemented.

The history confirms this is a root-cause bug, not a design change: `wheelA`
never reached `DepartmentHub` in the first place — `git show d94838c` (the
original PRP 02 commit) already reads `const deg = index * W_STEP`. Two later
commits, `b3d4863` ("align selected department at top-center focal position")
and `b40cb43` ("center selected department hub … on center back dot"), then
worked around the resulting navigation breakage by translating the container
from `focusedIdx`, leaving `wheelA` driving the spokes alone. Fixing the root
cause should let both workarounds be deleted.

Related: the reference's centre — Company Knowledge Base as node zero, the thing
every `BUILDS ON` chain terminates at (spec §7) — is a bare copper circle in
`Spokes.tsx`, unlabelled and unclickable, and F1 means it currently paints black.

### F5 — the "fan" is a full circle — deliberately, but off the record (radial map)
PRP 03 and epic decision D2 both specify `FAN_SPAN = 182°`. `FanView.tsx:16`
sets `FAN_SPAN = 360 * (Math.PI/180)`.

**This was a decision, not an oversight, and the finding is misleading without
that.** `git show 35d3b23` (PRP 03) shipped it correctly — `FAN_SPAN = 182°`,
`R_BASE = 410`, `R_STEP = 214`, cursor starting at `-FAN_SPAN/2`, per spec.
Commit `5e02028` then replaced it wholesale: *"redesign fan view to 360-degree
compact constellation so all job nodes fit inside screen bounds."*

The constraint behind that is real and the reference spec does not address it:
the original is a full-page canvas, while `/autonomia` renders the map in a
panel inside the app shell (`min-h-[500px]`). At 182° with spec radii the outer
ring lands well outside the viewport, and `dive()` hardcodes `scaleT = 1` with
no fit-to-content step. Going full-circle bought the space back.

So the defect is not "someone ignored the spec" — it is that a considered
trade-off lives only in a commit message while PRP 03, the epic README's D2, and
the reference all still assert 182°. The remediation is to fix the underlying
constraint (fit-on-dive), then decide the span deliberately and record it
wherever it lands.

Unambiguously stale either way: `RINGS` and `R_LABEL` (`FanView.tsx:17-18`) were
introduced *and used* by `5e02028`, then orphaned by `94027ff`'s fractal rework.
They are dead today, while the guide arcs use a separate literal `[165, 265, 325]`.

Crowding is a live problem at either span: Sales' 26 jobs across 8 groups give
~13.8° per job, ≈64px of arc at r=265 for a 74px node — before counting the
always-visible `w-44` (176px) name label under each one. Halving the span
doubles the overlap.

The same pattern recurs across this file's history — deliberate, reasoned in the
commit message, recorded in no PRP: `D` 470→410 and `SPAN` 140°→110°
(`3212543` "4 distinct non-overlapping orbital zones", `f996cc3` "labels 100%
visible on screen"), and constellation branches pointing **inward** (`0e8b11e`
"unified fractal mandala") where PRP 02 §3 and spec §3 both say they grow
outward. Treat the PRP-vs-code gap as a documentation debt to settle, not a list
of regressions to revert.

### F6 — sky and fan disagree about which jobs exist (radial map)
`SkyView.tsx:28` reads `{ presentation: 'staged' }` (137 jobs). `FanView.tsx:33`
passes no filter (165 jobs, always-on included). Diving into Sales therefore
shows 26 nodes where the constellation showed 22. The reference spec §13 calls
this out as a decision to make deliberately ("the original quietly drops them");
here it was made twice, differently.

### F7 — `Ambience` generates random star positions during render
`Ambience.tsx:15-26` calls `Math.random()` inside `useMemo`, which runs during
the server render of this client component. The server's coordinates and the
client's differ, so every star hydrates mismatched. React discards and re-renders
the subtree; the console fills with hydration errors on every `/autonomia?view=map`.

### F8 — the wheel listener is torn down and re-attached on every animation frame
`MapView.tsx:28-39` depends on `[engine]`, and `useMapEngine` returns a fresh
object literal each render while its rAF loop calls `setRenderTick` on every
animating frame. `removeEventListener`/`addEventListener` therefore run ~60×/s
during any motion. The rAF loop itself also never parks — it re-schedules
forever even when every spring has settled.

### F9 — mini job dots are drawn 4.5px off their own connector lines
`DepartmentHub.tsx:157-161` puts `-translate-x-1/2 -translate-y-1/2` in
`className` and `transform: translate(${jx}px, ${jy}px)` in `style`. The inline
transform wins outright, so the centering is silently dropped and each 9px dot
hangs off the end of the SVG line that is supposed to terminate at its centre.

### F10 — Skills catalog fetches an owner/admin endpoint for every role
`/autonomia` is open to `member` (`src/lib/permissions.ts:38`); `/api/deck/overview`
is owner/admin (`requireDeckAccess` → `requireDeckUser`). `SkillsView.tsx:24`
calls `useDeckOverview()` unconditionally, so a member load fires a guaranteed
403 and writes that error into the **shared** `deck-store`. `CoverageView.tsx:26`
— the precedent from the completed epic — guards the same fetch behind `canEdit`.

### F11 — clicking a skill dot on the map loses the skill
`FanView.tsx:201` passes `onSelectSkill={() => setParams({ view: 'skills' })}`,
discarding the `skillId` that `JobNodeMap` hands it. The user lands on an
unfiltered catalog. `SkillsView` holds its selection in local state
(`useState<Skill|null>`) with no URL param, so there is nothing to deep-link to
yet — the two halves of the bridge were never joined.

### F12 — status blocks and docs are stale
All four `autonomy-radial-map` PRPs still read `📝 PROPOSED` and its README's
table reads `⏳ Not started`, though the code shipped across seven commits
(`6de95a8`…`8544433`). `docs/AUTONOMY-MAP.md:86` still states, under *What this
is not*, **"No MAP view yet: The third core tab (MAP) is reserved for a future
epic."** Neither the MAP view nor the Skills catalog is documented anywhere.
`AGENTS.md`'s alpha-gaps section likewise still describes only the completed
board epic.

## Out of scope (real, but not caused by these epics)

`animate-in` / `fade-in` / `zoom-in` / `slide-in-from-right` compile to **nothing**
— neither `tailwindcss-animate` nor `tw-animate-css` is a dependency, and
`globals.css` defines no such utilities. 26 files repo-wide use them, most of
them `/deck` and `/capabilities` from earlier epics. It does mean PRP 03's
staggered-entry requirement is unmet in `JobNodeMap.tsx` (its `animationDelay`
and `--d`-equivalent drive an animation that does not exist), so PRP 02 below
implements that stagger with a real keyframe rather than pretending the utility
works. Fixing the repo-wide usage belongs in its own PRP.

## Fixed decisions

- **D1 — the call sites move to house tokens; `copper`/`ivory` are not defined.**
  Adding them to `globals.css` would be the smaller diff, but it would reverse a
  locked owner decision (see F1). Rewrite the 33 classes and the 3 SVG fills onto
  existing tokens, following `map-theme.ts`.
- **D2 — the map allowlist entry comes out.** No new surface earns a permanent
  exemption. `autonomy.map` joins `es.json` and `en.json` at full parity.
- **D3 — the map and its PRPs are reconciled in whichever direction is right,
  per divergence.** Some gaps are bugs (the wheel never rotating — `wheelA` never
  reached the hubs). Others are considered trade-offs forced by rendering in a
  panel rather than a full page, argued in commit messages and never written
  down (the 360° span, the inward branches, `D`/`SPAN`). Fix the first kind;
  for the second, fix the *underlying constraint* first, then record the
  decision in the PRP and the epic's D-list. Do not revert a deliberate change
  just because the reference disagrees.
- **D4 — no schema, API, or catalog changes.** Every fix here is presentation,
  state, or copy. `catalog.json`, the migrations, and `/api/autonomy/*` are
  untouched.

## PRPs in Order

| # | PRP | Status | Goal |
|---|---|---|---|
| 01 | [Design tokens & i18n debt](01-tokens-and-i18n.md) | ✅ COMPLETED | Moved `copper`/`ivory` onto house tokens (`gold`/`foreground`), removed the map's i18n allowlist entry and translated it, fixed the lint's multi-line blind spot (and the 8 real violations it surfaced, 5 outside this epic). F1 · F2 · F3 |
| 02 | [Map physics & layout conformance](02-map-conformance.md) | ✅ COMPLETED | Wheel now rotates the hubs (root cause fixed, both nav workarounds removed); dive() fits the fan to the container, then 182° won on its own merits; sky and fan show the same job set; hub core got a knowledge-base identity; hydration mismatch, wheel-listener churn, and dot centering fixed — plus a wheel-drag rendering bug found mid-fix. F4 · F5 · F6 · F7 · F8 · F9 |
| 03 | [Skills catalog correctness & docs](03-skills-and-docs.md) | ✅ Completed except §5 | Gated the deck fetch by role, joined the map→catalog skill bridge, raised the coverage-match bar past a 2-token-overlap guess, implemented the entrance stagger PRP 01 promised for PRP 02, trued up every status block and doc. §5 (browser QA pass) didn't run — no test credentials in this environment. F10 · F11 · F12 |
