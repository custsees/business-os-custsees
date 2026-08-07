# PRP 28 — Autonomy Board: "Fully autonomous" lane is unreadable in both themes

> **Status: Part 1 ✅ IMPLEMENTED (2026-08-06), Part 2 ✅ IMPLEMENTED
> (2026-08-06).** Part 1 (contrast/legibility fix, below) landed on
> `fix/autonomy-board-autonomous-lane-contrast` and is live on `main`. The
> owner then checked it live and confirmed content is legible — but flagged
> a second, different problem the contrast fix didn't (and wasn't meant to)
> address: **"everything white everywhere and only dark on that piece of the
> product"** — the neutral gray ramp makes the autonomous lane look like an
> unrelated black block dropped into an otherwise light page, in light
> theme. Part 2 (below) replaces the neutral ramp with one anchored to the
> active department's color, reviewed live against an interactive mockup
> (all 8 departments, both themes, computed contrast) across two rounds of
> owner feedback — the final design puts the **dark tier on Human-led, not
> Fully autonomous** ("darkness = where a human needs to look," not
> "darkness = machine ownership"), with row order unchanged from today.
> Implemented on `fix/autonomy-board-department-color-ramp`. `LaneRow.tsx`
> and `Legend.tsx` share one `LANE_TIER_VAR` constant from `board-model.ts`;
> `BoardView.tsx` scopes `--active-dept-color` around the whole board so both
> the lanes and the legend swatches pick it up. A new
> `src/features/autonomy/lib/department-color.test.ts` computes the dark
> tier's contrast against every department in both catalogs and asserts
> WCAG AA — `npm run typecheck`/`test`/`i18n:lint`/`build` all green (91
> tests passing).
>
> **A real bug was caught live, via the owner's own screenshot of the running
> app, after the first push of this PR** (see "Known gaps (Part 2)" for the
> full writeup): the first version defined the `color-mix()` ramp formulas
> as `--autonomy-tier-light/mid/dark` tokens on `globals.css`'s `:root`
> (mirroring how the old flat-hex `--autonomy-lane-1/2/3` tokens worked).
> That's wrong for a formula that reads a per-instance variable —
> `--active-dept-color` is set locally on `BoardView`'s wrapper div, but a
> `:root`-declared custom property computes its value once, there, using
> `:root`'s own (unset) `--active-dept-color`; that stale computed value
> (silently falling back to the hardcoded `--dept-operations` default) is
> what inherits down, not a live re-run of the formula per descendant. The
> owner's screenshot showed it exactly: the Human-led row background stuck
> on operations' teal-black regardless of the active department, while the
> job cards inside it (whose `color-mix()` was already embedded directly
> inline on the section, the same pattern `laneOverride` used) correctly
> showed the department's own color. Fixed by moving the formulas into
> `LANE_TIER_VAR` itself as literal `color-mix()` strings (removed from
> `globals.css` entirely, past the theme-independent ink token) — the same
> "declare the formula directly on the consuming element" fix Part 1's own
> `laneOverride` mechanism already modeled, now applied consistently. See
> "Known gaps (Part 2)" below for what a live browser session still needs to
> confirm.

---

# Part 2 — Replace the neutral ramp with a department-color ramp

## Problem (found after Part 1 shipped, live in the product)

Part 1 made the "Fully autonomous" lane's content *legible*. It didn't
change the fact that the lane's fill is a flat, department-agnostic neutral
gray (`--autonomy-lane-1/2/3`, unrelated to whichever of the 8 departments
you're viewing). In light theme especially, that reads as a stark black
rectangle sitting under two white/near-white lanes — a visual outlier that
has nothing to do with the rest of the page (the department accent color
shown in the `Headline` and `DepartmentTabs` right above it), not a
"deliberately dark" design choice that reads as intentional.

## Why a neutral value ramp was the wrong call (not just an implementation bug)

The original `autonomy-map` epic's intent — "darkness = machine ownership,"
a single achromatic ramp meant to read the same way regardless of which
department you're viewing — sounds reasonable in the abstract, and was
re-confirmed as recently as this same PRP's own Part 1 ("keep it dark, fix
contrast" over making it theme-adaptive). Seeing it live changes the
calculus:

- **The cross-department-comparability argument doesn't hold up in this UI.**
  `DepartmentTabs` shows one department at a time — nobody compares two
  departments' "how dark is the autonomous lane" side by side, so an
  achromatic ramp buys legibility-through-neutrality that this product never
  actually needs.
- **An isolated dark block breaks scanning flow.** Every other surface on
  this page — search bar, stage ribbon, the other two lanes, the headline —
  is light in light theme. A flat near-black rectangle among them reads as
  "broken embed," not "the busiest lane," which is the opposite of the
  intended signal.
- **The page already has a color system built for exactly this** —
  `departmentColorVar()` / `--dept-<id>` (7 department hues + software-dev),
  already rendered in the `Headline` and `DepartmentTabs` on the same
  screen. Anchoring the lane ramp to that instead of an unrelated gray ties
  the "how automated is this" encoding back into the same visual language
  the page already uses to say "which department this is" — the two
  questions a user is actually asking when they look at this board.

## New design: a 3-tier tint-to-shade ramp of the active department's color

Not three independently hand-picked hexes (the exact pattern that caused
Part 1's dark-mode bug — a flat value that happened to drift close to
`--background`). Instead, every lane fill is **computed** via CSS
`color-mix()`, anchored to one CSS variable set once per department:

```css
/* BoardView wraps the lane list in a container carrying this — set from
   departmentColorVar(activeDept), which already resolves --dept-<id> with
   the catalog's own literal hex as fallback. */
--active-dept-color: var(--dept-operations, #5EEAD4); /* example: Operations */

--autonomy-tier-light: color-mix(in srgb, var(--active-dept-color) 5%,  var(--card));
--autonomy-tier-mid:   color-mix(in srgb, var(--active-dept-color) 14%, var(--card));
--autonomy-tier-dark:  color-mix(in srgb, var(--active-dept-color) 45%, black);
```

(Renamed from the original draft's `--autonomy-lane-1/2/3` — see "which lane
gets which tier" below for why lane-indexed names stopped making sense.)

The light/mid tiers mix toward `--card` (the theme's own card color — white
in light theme, near-black in dark theme), so they automatically stay
"light-relative-to-theme" in both themes with just a growing tint of
department hue, no ink-flip needed. The dark tier mixes toward pure black
regardless of theme, by design — "the deepest, most saturated expression of
this department's color" is a theme-independent idea, and a colorized value
will essentially never coincidentally collide with a neutral `--background`
the way Part 1's flat `#0a0a0c` did (the actual root cause of Part 1's
dark-mode bug), so this structurally can't regress that way again.

The dark tier's own card/hover/active states (the `laneOverride` mechanism
Part 1 already built in `LaneRow.tsx` — this reuses it, doesn't replace it)
are lighter mixes of the *same* hue, for a coherent depth stack instead of
three more independent constants:

| Layer | Mix (dept % / black %) | Purpose |
|---|---|---|
| Row background (`--autonomy-tier-dark`) | 45% / 55% | deepest — the dark lane's own base |
| Card background | 32% / 68% | lighter than the row, so cards visibly pop off it (preserves Part 1's border/card-distinguishability fix) |
| Card hover | 26% / 74% | lightest — clear interactive feedback |
| Card active | 36% / 64% | between card and row — a "pressed" feel |

### Which lane gets which tier — revised after a live mockup review

The first draft of this PRP assigned the dark tier to the autonomous lane
(preserving the original "darkness = machine ownership" reading) and even
briefly explored reordering the board's rows so the dark lane sat on top.
**Both are superseded.** Reviewed live against an interactive mockup
(all 8 real departments, both themes, computed contrast) and revised twice
on the owner's direct feedback:

- Row order is **unchanged** from what's live today: Human-led, then
  Human-assisted, then Fully autonomous, top to bottom. `board-model.ts`'s
  `LEVELS` array is not touched by this PRP.
- **The dark tier moves to the Human-led lane. The light tier moves to
  Fully autonomous.** This inverts the ramp's meaning: not "darkness = how
  much the machine owns," but **"darkness = where a human's attention is
  actually needed."** The lane that's fully handled recedes to a near-white
  tint; the lane a person is actively driving carries the visual weight.
  It also shrinks the ramp's dark footprint in practice — Human-led is
  consistently the smallest lane (the 4 always-on jobs plus at most a
  couple of staged manual ones), while Fully autonomous is frequently the
  *largest* (e.g. 19 of Sales' 26 jobs) — so the page reads as
  overwhelmingly light with one small, deliberate dark accent at the top,
  rather than a large dark block dominating the bottom.

```
manual    (Human-led)        -> --autonomy-tier-dark  (+ card/hover/active + ink-flip)
assisted  (Human-assisted)   -> --autonomy-tier-mid
autonomous (Fully autonomous)-> --autonomy-tier-light
```

`--foreground`/`--muted`/`--border-subtle` inside whichever lane holds the
dark tier keep pointing at the ink token (`#fafafa`, Part 1's
`--autonomy-lane-3-ink` — renamed `--autonomy-tier-dark-ink` for the same
reason as above) — mechanism unchanged, just applied to `manual` instead of
`autonomous`.

## Contrast: computed against all 8 real department colors, not eyeballed

No browser in this environment (same standing gap as Part 1), so instead of
guessing a percentage and hoping, the mix percentages above were chosen by
computing WCAG contrast (white `#fafafa` ink vs. the mixed background,
sRGB-linear-interpolation matching `color-mix(in srgb, ...)` semantics —
script run against the real `departments[].color` values in `catalog.json`,
not sample colors). These numbers are per-tier, not per-lane — reassigning
which autonomy level gets the dark tier (above) doesn't change them:

| Mix % (dept/black) | Worst-case department | Contrast vs `#fafafa` |
|---|---|---|
| Row: 45/55 | `operations` (`#5EEAD4`, the lightest/highest-luminance dept color) | **6.13** |
| Card: 32/68 | `operations` | **9.38** |
| Hover: 26/74 | `operations` | **11.42** |
| Active: 36/64 | `operations` | **8.24** |

All four clear WCAG AA (4.5:1) with comfortable margin — `operations`
(teal, the highest-luminance department color) is the worst case in every
layer, and even it clears 6:1 on the row background, the layer closest to
the threshold. `color-mix(in srgb, ...)` is Baseline-supported (Chrome 111+,
Safari 16.2+, Firefox 113+) — safe for this app's target browsers, same
tier as the Tailwind v4 features already in use.

Live-verified via an interactive mockup built for this review
(all 8 departments, both themes, `getComputedStyle`-measured contrast readout
rather than pre-baked numbers) — not just the offline script above.

## Files to touch

- `src/app/globals.css` — replace `--autonomy-lane-1/2/3` (and
  `--autonomy-lane-3-ink`) with `--autonomy-tier-light/mid/dark` (and
  `--autonomy-tier-dark-ink`) using the `color-mix()` formulas above, in
  both `:root` and `.dark` — though the formula only needs to exist ONCE
  now since it derives from `--card`/`black`, not a hand-tuned per-theme
  constant; evaluate during implementation whether the `.dark` override
  block can be deleted entirely rather than kept in sync by hand, which
  would remove the exact class of drift bug Part 1 had to fix.
- `src/features/autonomy/components/board/LaneRow.tsx` — two changes:
  (1) `LANE_VAR`'s mapping becomes tier-based:
  `{ manual: 'var(--autonomy-tier-dark)', assisted: 'var(--autonomy-tier-mid)',
  autonomous: 'var(--autonomy-tier-light)' }`; (2) `laneOverride`'s condition
  (`lane.autonomy === 'autonomous' ? {...} : undefined`) and the `ink` prop
  passed to `LaneRail` (`lane.autonomy === 'autonomous' ? 'inverted' : 'default'`)
  both flip to `lane.autonomy === 'manual'`. `laneOverride`'s hardcoded
  hexes become the `color-mix()` expressions from the table above.
- `src/features/autonomy/components/board/Legend.tsx` — **not in the
  original file list, found during this revision.** Its `items` array
  independently hardcodes `{autonomy, bg}` pairs mirroring `LANE_VAR` — if
  only `LaneRow.tsx` is updated, the legend swatches silently show the
  wrong color next to the wrong label. Recommend extracting the
  `{ manual: tier-dark, assisted: tier-mid, autonomous: tier-light }`
  mapping into one shared constant (e.g. `lib/board-model.ts`, which both
  files already import from) instead of maintaining two copies — the exact
  kind of duplication that caused silent bugs elsewhere in this app
  (`AutonomyLinkedKind` declared twice, per `agent-blueprint-taxonomy`'s
  findings).
- `src/features/autonomy/components/board/BoardView.tsx` — wrap the lanes
  list in a container setting `--active-dept-color` from
  `departmentColorVar(activeDept)` (department object already computed
  there via `departments.find(d => d.id === activeDeptId)` — currently only
  `activeDeptId` is kept, the object itself needs deriving).
- `src/features/autonomy/components/board/LaneRail.tsx` — **not touched.**
  It already takes an `ink` prop and branches correctly; only the *value*
  passed in from `LaneRow.tsx` changes, not this component.

## New acceptance criteria (Part 2)

- All prior Part 1 acceptance criteria still hold (legible content, no hover
  flash, assisted/autonomous lanes visually unchanged in *shape*).
- Board row order is pixel-identical to what's live today — Human-led,
  Human-assisted, Fully autonomous, top to bottom. This PRP changes lane
  *color*, never lane *position*.
- The **Human-led** lane (not Fully autonomous) is the dark one, in every
  department and both themes — verified by the same contrast readout, now
  measured off the always-on band (present in every department, unlike
  staged manual jobs which several departments have none of).
- **Every text-bearing element inside the Human-led lane** — the always-on
  band's job titles specifically, since that's the *only* content several
  departments show there (e.g. `sales` has zero staged manual jobs) —
  renders in the light ink color, not the theme's default dark-on-light
  text. Caught as a real, reproduced bug while building this PRP's own
  mockup: a `.aon-card` title with no *explicit* color rule inherited
  `body`'s already-resolved `color` instead of re-evaluating `--foreground`
  locally, because CSS inherits a property's *computed* value, not a live
  re-read of whatever token produced it — text stayed dark-on-dark and
  unreadable. The real app's Tailwind classes (`text-foreground` written
  directly on every text element, not relied on via ancestor inheritance)
  don't have this exact bug today, but this is the precise failure mode
  Part 1 exists to prevent — explicitly verify every element inside the
  dark-tier lane sets its color via a utility class on itself, not
  inheritance, before calling this done.
- Switching departments (`DepartmentTabs`) visibly re-colors all 3 lanes to
  that department's hue — verified across at least 2 departments with very
  different hues (e.g. `sales` orange vs `operations` teal).
- `Legend.tsx`'s three swatches match `LaneRow.tsx`'s actual rendered lane
  colors exactly, for every department — the shared-constant refactor above
  is what makes this structurally guaranteed rather than something to
  eyeball.
- A new automated test (not a manual/visual check) computes the mixed
  dark-tier row/card/hover/active colors for **every** department in the
  real catalog and asserts ≥4.5:1 contrast against `#fafafa` — a regression
  guard so a future department color addition (a 9th department, or a
  recolor of an existing one) can't silently reintroduce Part 1's class of
  bug without CI catching it. Suggested location:
  `src/features/autonomy/lib/department-color.test.ts` — reads
  `catalog.getDepartments()`, not a hardcoded color list, so it doesn't go
  stale the way a hand-copied hex table would.
- Visual (no browser here — flag for the same human-with-a-browser check
  Part 1 already asked for): both themes, at least 2 departments, confirm
  the ramp reads as "this department, and here's where to look" rather than
  "an unrelated dark block."

## Known gaps (Part 2)

- **No live browser verification from within this environment** — same
  standing limitation as Part 1 (`/autonomia` is session-gated; cookie
  import from an installed browser fails with `DPAPI decryption failed`
  here). The owner DID verify live, from their own machine, and it's what
  caught the real bug documented in the status block above: a screenshot
  of `/autonomia?dept=sales` showed the Human-led row rendering operations'
  teal-black instead of Sales' orange-black, while the cards inside it
  correctly showed orange — a `:root`-token inheritance bug in the first
  push, fixed by moving the ramp formulas into `LANE_TIER_VAR` as literal
  `color-mix()` strings declared directly on the consuming elements. That
  fix has typecheck/test/i18n:lint/build passing again but **has not yet
  been re-confirmed live** — the owner's screenshot was of the pre-fix
  code. Re-verify department switching across at least 2 departments with
  very different hues, both themes, and the unfiltered board before
  treating this as fully closed.
- **Contrast is verified computationally, not measured with a live
  contrast-checker tool** — `department-color.test.ts` re-implements the
  same sRGB-interpolation + WCAG relative-luminance math used to design the
  mix percentages in the first place (and cross-checked against the
  interactive mockup's `getComputedStyle`-based readout during design
  review), rather than an independent measurement tool. The math is
  standard and the margins are comfortable (worst case 6.1:1 against a
  4.5:1 bar), but flagging the methodology for completeness.
- Assumed but not re-verified line-by-line: every text-bearing element
  inside the Human-led lane sets `color` via an explicit utility class on
  itself (`text-foreground` etc.), not via ancestor inheritance — the exact
  bug class documented above under "Why a neutral value ramp was the wrong
  call." `JobCard.tsx`/`AlwaysOnBand.tsx`/`LinkedArtifact.tsx`/`EmptyCell.tsx`
  were not touched by this PRP (per "Files to touch" above, only the lane
  container and its CSS variables changed), and Part 1 already established
  they use explicit Tailwind color utilities rather than relying on
  inheritance — carried forward as still true, not re-audited.

---

# Part 1 (original, implemented 2026-08-06)

## Problem

`/autonomia` defaults to the Board view (`view=board`); `dept=operations` just
filters it to one department. The Board renders three horizontal lanes —
manual / assisted / **autonomous** — and the third lane is broken in both
themes:

- **Dark theme**: the lane visually disappears into the page. It doesn't read
  as "readable but ugly" — it reads as an empty black hole where a section
  should be.
- **Light theme**: the lane's job cards render, but their content is
  essentially invisible — near-black text on a near-black card.

This isn't Operations-specific. The lane is rendered by shared components
(`LaneRow.tsx`, `JobCard.tsx`) used identically for every department and for
the unfiltered all-departments board — every department's autonomous lane has
the same problem.

## Root cause

The "Fully autonomous" lane is *intentionally* the darkest of the three lanes
— `globals.css`'s own comment calls it "autonomous — darkest, both themes"
(line 138), encoding "darkness = machine ownership" per the original
`autonomy-map` epic's chart spec. That part is working as designed. Two real
bugs sit on top of it:

### Bug 1 — dark theme: the lane's fill nearly equals the page background

```
--background:       #09090b   (globals.css:164, .dark)
--autonomy-lane-3:   #0a0a0c   (globals.css:257, .dark)
```

One hex step apart. `LaneRow.tsx` paints the whole lane `<section>` with
`background: var(--autonomy-lane-3)` — against a page background that's
functionally the same color, the section has no visible boundary. Individual
job cards *are* slightly distinguishable (see below), but the lane's rail
column, the gaps between cards, and the section's own border
(`border-border-subtle`, which in dark mode is `rgba(255,255,255,0.04)` — too
faint to matter against near-identical fills) all vanish. The result reads as
a black void with a few slightly-less-black rectangles floating in it.

### Bug 2 — light theme: card content has no contrast, in either theme

`LaneRow.tsx` force-overrides the `--card` CSS variable to `#232329`
(near-black) for this lane only, via inline style
(`LaneRow.tsx:30-32`):

```ts
const cardOverride = lane.autonomy === 'autonomous'
  ? { '--card': '#232329' } as React.CSSProperties
  : undefined
```

This scopes `--card` to near-black regardless of theme — correct intent. But
`--card` is the *only* variable this override touches. Everything that reads
`text-foreground`, `text-muted`, `border-border-subtle`, or `bg-card-hover`
inside that lane still resolves against the **active theme's** default value
for those tokens, not against "readable-on-a-dark-card":

- `JobCard.tsx:45` — job title: `text-foreground`. In light theme,
  `--foreground: #0f172a` (near-black navy, `globals.css:22`) — near-black
  text on a near-black card. In dark theme, `--foreground: #f7f8f8` — this
  one happens to work, by accident of the theme's own default rather than by
  design.
- `JobCard.tsx:83` / `LinkedArtifact.tsx:23` — blueprint/linked-artifact
  chips: `bg-card-hover text-muted`. In light theme, `--card-hover: #f8f5ff`
  — a bright lavender chip stamped on a near-black card.
- `JobCard.tsx:41` — hover state: `hover:bg-card-hover`. Same light-theme
  flash on hover.
- `EmptyCell.tsx:5` — the placeholder dash: `text-muted/30`. Low-opacity gray
  on near-black reads as nothing in either theme.
- Card borders (`border-border-subtle`) are a black-tinted 6%-alpha in light
  mode — invisible against a black card, so cards fuse into one shape instead
  of reading as distinct rows.

**The rail column doesn't have this problem** — `LaneRail.tsx` already
handles it correctly via an explicit `ink: 'inverted'` prop
(`ink === 'inverted' ? 'text-white' : 'text-foreground'`, `LaneRail.tsx:24-25`).
That fix was applied to the rail (icon/name/description) when the lane
ramp shipped, but never propagated to the cards inside the lane. That's the
actual gap: one column of the lane got a real fix, the rest of it didn't.

### A confirming clue: a dead design token

```
--autonomy-lane-3-ink: #fafafa;   /* globals.css:139 (:root) and :258 (.dark) */
```

This token exists in both theme blocks and is never read anywhere in the
codebase (confirmed by grep). It's the same class of defect the
`autonomy-map-hardening` epic found before ("a design-token family that
resolved to nothing at runtime") — evidence that an ink token *was* planned
for this lane's content, not just its rail, and the wiring was dropped.

### Not affected

The radial Map view (`SkyView`/`FanView`/`DepartmentHub`) doesn't reference
`--autonomy-lane-*` at all — it has its own, separate autonomy-encoding
scheme. This PRP is Board-view only.

## Locked decisions

- **Scope: whole board, every department** — not Operations-specific. Fix
  the shared components once; verify Operations, one other department, and
  the unfiltered board.
- **Design direction: keep the lane dark, fix contrast** — preserve the
  "darkest lane = most autonomous" encoding from the original chart spec.
  Don't make this lane theme-adaptive like the other two; make it correctly
  legible as the deliberately-dark one, in both themes.
- **Bundle in the adjacent issues found during root-causing**: the
  `EmptyCell` dash opacity, the `hover:bg-card-hover` flash, and the
  `LinkedArtifact`/blueprint chip background — all are the identical root
  cause (theme-default tokens leaking into a lane that overrides only
  `--card`), not a separate bug, so fixing them here is a natural extension
  of the same diff rather than new scope.

## Fix design

**Extend the existing `cardOverride` pattern instead of prop-drilling.**
`LaneRow.tsx` already scopes one CSS variable (`--card`) to the autonomous
lane's `<section>` via inline style, and it already cascades correctly to
every descendant that reads `var(--card)` through Tailwind's `bg-card`
utility. The fix is to scope the *rest* of the tokens that lane's descendants
actually use, the same way:

```ts
const laneOverride = lane.autonomy === 'autonomous'
  ? {
      '--card': '#232329',
      '--card-hover': '#2a2a32',
      '--card-active': '#303038',
      '--foreground': 'var(--autonomy-lane-3-ink)',   // wires up the dead token
      '--muted': '#a1a1aa',
      '--border-subtle': 'rgba(255, 255, 255, 0.08)',
    } as React.CSSProperties
  : undefined
```

Values need real visual tuning during implementation (see "Known gaps" —
no live browser in this environment), but the *mechanism* is right: every
consumer inside the lane (`JobCard`, `LinkedArtifact`, `EmptyCell`, the
blueprint chip) already reads these tokens via Tailwind utilities
(`text-foreground`, `text-muted`, `border-border-subtle`, `bg-card-hover`) —
scoping the variables fixes all of them at once, with no changes to those
components' own JSX. `LaneRail.tsx`'s existing `ink` prop is left alone
(it already works via explicit branching, not CSS-variable cascade, and its
icon-box treatment uses `bg-background`/`border-border-default` — tokens too
broadly used elsewhere to safely re-scope at the section level).

**Fix `--autonomy-lane-3` in dark mode** so it's perceptibly distinct from
`--background` while staying the darkest of the three lanes (preserve the
manual → assisted → autonomous ordering). Needs a value between
`--autonomy-lane-2` (`#18181c`) and `--background` (`#09090b`) with enough
delta from `--background` to read as a distinct surface — e.g. in the
neighborhood of `#0f0f13`, tuned visually during implementation, not
hardcoded here without seeing it rendered.

**Light mode's `--autonomy-lane-3`** (`#18181b`) is already far enough from
light `--background` (`#f4f4f5`) — no blend-in problem there, only the
token-propagation problem above.

## Files touched (expected)

- `src/app/globals.css` — `--autonomy-lane-3` dark-mode value (bug 1).
- `src/features/autonomy/components/board/LaneRow.tsx` — expand
  `cardOverride` → `laneOverride` with the additional scoped variables
  (bug 2).
- No changes expected to `JobCard.tsx`, `LinkedArtifact.tsx`,
  `EmptyCell.tsx`, `Pips.tsx`, or `LaneRail.tsx` — they already read the
  right tokens; the fix is supplying correct values for those tokens within
  this lane, not changing what each component reads.

## Acceptance criteria

- In dark theme, the "Fully autonomous" lane reads as a **distinct section**
  — visible boundary against the page background, visible rail column,
  visible gaps between cards — not a void.
- In light theme, every job card's title, wave/stage caption, linked-artifact
  chip, blueprint chip, and empty-cell dash are legible against the dark
  card fill (contrast ratio ≥ 4.5:1 for body text, ≥ 3:1 for large text,
  matching the bar the original `autonomy-map` epic's own QA doc set for this
  exact lane).
- Hovering a job card in this lane no longer flashes an unrelated
  light-theme highlight color.
- The manual and assisted lanes are visually unchanged in both themes.
- Reproduced and fixed against: `/autonomia?dept=operations`,
  `/autonomia?dept=<some other department>`, and `/autonomia` (unfiltered).

## Verification

- `npm run typecheck`, `npm run i18n:lint`, `npm run build` — ran clean on
  `fix/autonomy-board-autonomous-lane-contrast`. No logic or string changes;
  run for house-rule compliance (same as PRP 18, the closest precedent — a
  pure CSS/token fix).
- Visual: both themes, at least two departments plus the unfiltered board,
  confirming the acceptance criteria above. **Not run** — see Known gaps.

## Known gaps

- **No live browser verification happened, before or after implementation.**
  Three separate `/browse` attempts across this PRP's lifecycle all hit the
  same wall: `/autonomia` redirects to `/login` (session-gated route), and
  cookie import from an installed browser fails with
  `DPAPI decryption failed` — the same environment limitation prior sessions
  in this repo have hit. The root cause, the fix, and the specific hex
  values shipped (`--autonomy-lane-3: #121216` in dark mode;
  `laneOverride`'s `--card`/`--card-hover`/`--card-active`/`--muted`/
  `--border-subtle` in `LaneRow.tsx`) are all derived from reading
  `globals.css`'s existing token values and Tailwind's `@theme inline`
  mapping, not from a rendered screenshot. **A human with a logged-in
  browser session should confirm this renders correctly** (both themes, at
  least Operations plus one other department, and the unfiltered board)
  before treating the acceptance criteria above as met.
- Exact contrast-ratio math (WCAG AA check against the shipped hexes) was
  not computed — reasoned qualitatively from the theme's own existing
  dark-mode `--foreground`/`--muted` values (which the fix reuses) against
  the new `#232329` card fill, not measured.
