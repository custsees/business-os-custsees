# PRP 05: Journeys 3 & 4 — *Hire a blueprint* and *Read the map*

> **Epic:** Guided Tour (`guided-tour`)
> **Status:** ✅ Implemented (2026-08-07, PR TBD) — typecheck/test/i18n:lint/
> validate:autonomy/build all green. All four journeys the epic promised now
> exist. The epic-level acceptance criterion (a genuine browser click-
> through, all four journeys, both themes, both locales, desktop and
> mobile, once as a member) is still open — no browser has been reachable
> from any session in this epic's history, and this PRP is not an
> exception. Everything below was verified by reading code, running the
> automated gates, and reasoning through the actual click/route/DOM
> sequence by hand — not by watching it render.
> **Dependencies:** 01, 02, 03 (engine, gating, anchors, handoff pattern), 04
> (`?tour=` is how these get linked)
> **Ships:** the two remaining journeys, plus the epic's cleanup

**Implementation notes — real findings, not just plan execution:**

1. **The SVG anchor caveat this PRP's own §3 warned about does not apply.**
   Read `SkyView.tsx`/`FanView.tsx`/`DepartmentHub.tsx`/`JobNodeMap.tsx`
   before authoring, as instructed — every clickable node (hub circles, job
   nodes) is a plain HTML `<div>` positioned via CSS `transform`, not a real
   SVG shape. The `<svg>` elements present are decorative-only connector
   lines (`pointer-events-none`, no anchors on them). No `scrollIntoView`
   guard was needed; `useAnchorRect` (PRP 02) works unmodified.
2. **Found and fixed a real bug in TourHost's route-matching, not
   hypothetical.** `pathname === step.route` can never be true for any
   route carrying a query string (`usePathname()` never includes one), so
   a step like `/autonomia?view=board` re-pushed on every render where the
   effect's deps changed. Harmless for PRP 03's journeys (nothing else
   depended on the extra params), but this PRP's own step 7
   (`/capabilities?tab=agents`, landing after the real Hire click already
   navigated to `...&item=<id>&review=1`) would have had the redundant push
   strip those params and never open the review screen at all. Fixed by
   comparing pathname plus only the query params the step actually
   declares — see the effect's own comment in `TourHost.tsx`.
3. **Added whole-tour gating (`TourDef.requiresModule`/`requiresRole`),
   the one engine generalization this PRP pre-authorized.** Confirmed it's
   not just convenience: `hire-a-blueprint` has no journey card to hide
   behind on the `?tour=` path (unlike the `/guide` hub, where JourneyDef's
   own `requiresRole` already hides the card for a member) — without
   tour-level gating, a member could start it directly via URL if even one
   step happened to lack its own `requiresRole`.
4. **`blueprints.hire`'s wrapper stays INSIDE the `showHireButton`
   conditional**, not always-rendered. The PRP text read either way
   ("anchoring the wrapper keeps the anchor present when the button is
   not"); manual test #3 resolved it unambiguously — it expects a
   `deployed` blueprint to leave the anchor genuinely *missing* so the
   runtime fallback (PRP 02 §4) engages, not present-but-empty (which
   `useAnchorRect` would happily measure as a real zero-size rect and
   spotlight nothing).
5. **`__smoke` deletion confirmed safe before deleting**, per this PRP's own
   instruction: its three engine paths (anchored+flip, unanchored/centered,
   cross-route+click-to-advance) are now each exercised for real —
   anchored+flip by nearly every step in all four journeys, unanchored by
   every `intro`/`handoff` step, cross-route+click-to-advance by
   `automate-a-job`'s `open-job` and `read-the-map`'s `dive`/`job`.

---

## Goal

Author the last two journeys on a proven engine. **No new machinery.** If
this PRP finds itself adding an engine capability, that is a signal PRP 02 or
03 under-specified something — record it in the status block rather than
quietly widening the engine.

**Journey 3 — *Hire a blueprint*.** Owner/admin only: the
`agent-blueprint-hiring-flow` payoff — an open Agent Blueprint becomes a real
draft agent in one click.

**Journey 4 — *Read the map*.** The radial wheel: how to read it, and what
its two states mean.

## Ground truth (verified against the real components, 2026-08-07)

### Journey 3's surfaces

- `src/features/autonomy/components/blueprints/BlueprintsView.tsx` — the
  78-blueprint (business) / 41 (family) catalog with coverage badges.
- `src/features/autonomy/components/blueprints/BlueprintCoverageBadge.tsx` —
  reads **filled / in-progress / open** (the `agent-blueprint-hiring-flow`
  PRP 04 reframe). The internal `CoverageStatus` values are still
  `deployed`/`planned`/`unfulfilled` — **the tour copy must use the displayed
  vocabulary, not the internal one.**
- `src/features/autonomy/components/blueprints/BlueprintDrawer.tsx` —
  `z-50` (note: **lower** than `JobDrawer`'s `z-[110]`; the tour's `z-[200]`
  clears both). Hire button at `:185`, gated by
  `shouldShowHireButton(canEdit, coverage?.status)` — **hidden entirely** for
  a member and once a blueprint already reads `deployed`.
- `hireBlueprint()` → `src/features/agents-admin/lib/hire-client.ts`, then
  `router.push('/capabilities?tab=agents&item=<id>&review=1')` →
  `AgentReviewScreen`.
- **Coverage honesty rule** (`docs/AGENT-TAXONOMY.md`, taxonomy epic PRP 02):
  a fleet-inventory *name match* caps at **in-progress**. Only real job-board
  evidence or an explicit `agent_fleet_config.blueprint_ids` declaration
  reaches **filled**. This is a real product rule a user cannot infer from
  the badge alone — teach it.

### Journey 4's surfaces

- `src/features/autonomy/components/map/MapView.tsx` — composes
  `<Ambience/>` (`:62`), `<SkyView/>` (`:106`), `<FanView/>` (`:114`).
- Two states: **sky** (all departments as spokes) and **fan** (one
  department, dived in). `useMapEngine.ts` owns rotation/physics.
- `docs/AUTONOMY-MAP.md` "The MAP view" is the source for what each ring and
  spoke means. Read it before authoring; do not infer from pixels.
- The `autonomy-map-hardening` epic fixed twelve defects here (F1–F12),
  several of which were "the thing on screen did not mean what it looked
  like". Treat that epic's README as required reading — it is a list of the
  exact misreadings a first-time user will have.

## Detailed changes

### 1. Journey 3 steps — `hire-a-blueprint`

`requiresModule: 'autonomy'` and `requiresRole: ['owner','admin']` on the
**tour**, not per-step: a member cannot do any of it, so PRP 01 already
hides the card entirely (§8, "absent, not forbidden"). Add tour-level
gating to the registry if PRP 02 only implemented it per-step — that is the
one engine gap this PRP is allowed to close, since it is a 3-line
generalization of existing behavior.

| # | Step id | Route | Anchor | Placement | Advance | Teaches |
|---|---|---|---|---|---|---|
| 1 | `intro` | `/autonomia?view=blueprints` | — | center | none | A blueprint is a **role you can hire**, not a capability an agent has. Links to the hub's `blueprint` concept. |
| 2 | `catalog` | | `blueprints.grid` | top | none | Every role this catalog knows about, grouped by department. |
| 3 | `coverage` | | `blueprints.coverage-badge` | bottom | none | **filled / in-progress / open** — and *why* a name match only ever reaches in-progress. |
| 4 | `open` | | `blueprints.card` | right | click | Opens the drawer. |
| 5 | `jobs` | | `blueprints.drawer-jobs` | left | none | The jobs this role would own. This is what hiring actually buys you. |
| 6 | `hire` | | `blueprints.hire` | left | click | Scaffolds a **draft** agent — inactive until you activate it. Nothing goes live from this click. |
| 7 | `review` | `/capabilities?tab=agents` | `agents.review-screen` | center | none | Persona, model, tools, `blueprint_ids`. Activate or discard. |
| 8 | `handoff` | | — | center | none | Or just ask. |

Step 6 is the one that needs care. It **does** perform a real write — but
the user performs it, not the tour (decision 5 draws that line: the tour may
not *cause* writes; it may spotlight a button the human chooses to press).
The step body must say plainly that a draft agent will be created and that
it stays inactive. **Do not `advanceOn: 'click'` without that warning in the
body** — advancing silently past a real mutation is how a tour tricks
someone.

If the reviewer decides even that is too far, the fallback is
`advanceOn: 'none'` with the button spotlit and explained — the user hires
after the tour ends. Record whichever is chosen and why.

### 2. Journey 4 steps — `read-the-map`

`requiresModule: 'autonomy'`. Every role — the map is read-only.

| # | Step id | Route | Anchor | Placement | Advance | Teaches |
|---|---|---|---|---|---|---|
| 1 | `intro` | `/autonomia?view=map` | — | center | none | Same catalog as the board, shaped by **proportion** instead of sequence. |
| 2 | `spokes` | | `map.sky` | right | none | One spoke per department; length/density = how much lives there. |
| 3 | `rings` | | `map.sky` | left | none | Rings are the four waves — centre outward. |
| 4 | `dive` | | `map.department-hub` | bottom | click | Diving into a department opens the fan. |
| 5 | `fan` | | `map.fan` | top | none | Every job in that department, one arc per wave. |
| 6 | `job` | | `map.job-node` | right | click | Opens the same drawer as the board — **one job, two views, one state.** |
| 7 | `rise` | | `map.rise` | bottom | none | How to get back out. |
| 8 | `handoff` | | — | center | none | Or just ask. |

Step 6 is the load-bearing one: the map and the board are **not two
features**. Users who miss that treat the map as decoration.

Steps 2 and 3 share the `map.sky` anchor with different placements — legal,
and better than inventing sub-anchors for regions of one canvas.

### 3. `data-tour` anchors to add

| Anchor | File |
|---|---|
| `blueprints.grid` | `blueprints/BlueprintsView.tsx` (grid container) |
| `blueprints.card` | `blueprints/BlueprintCard.tsx` — **first card only**, via the `isTourAnchor` prop pattern PRP 03 established for `JobCard` |
| `blueprints.coverage-badge` | `blueprints/BlueprintCoverageBadge.tsx` — same first-only rule |
| `blueprints.drawer-jobs` | `blueprints/BlueprintDrawer.tsx` — the unlocked-jobs section |
| `blueprints.hire` | `blueprints/BlueprintDrawer.tsx` `:185` — the wrapper around the Hire button (it is conditionally rendered; anchoring the wrapper keeps the anchor present when the button is not) |
| `agents.review-screen` | `AgentReviewScreen.tsx` (root) |
| `map.sky` | `map/SkyView.tsx` (root) |
| `map.fan` | `map/FanView.tsx` (root) |
| `map.department-hub` | `map/DepartmentHub.tsx` — first only |
| `map.job-node` | `map/JobNodeMap.tsx` — first only |
| `map.rise` | `map/MapView.tsx` — the rise/back control |

**SVG anchor caveat.** The map renders into SVG. `data-tour` on an SVG
element is valid HTML and `querySelector` finds it, but
`getBoundingClientRect()` on an SVG child returns the **transformed** box —
which is what we want — while `scrollIntoView` is **not implemented on
SVGElement in all browsers**. PRP 02's host calls `scrollIntoView`
unconditionally. **Guard it** (`if (el instanceof HTMLElement)`), or anchor
to an HTML wrapper around the SVG region instead. This is the most likely
runtime failure in this PRP; verify it first, not last.

If `map.department-hub` and `map.job-node` cannot be reliably anchored
inside the SVG, fall back to `placement: 'center'` unanchored steps for 4
and 6. The journey still teaches; it just does not point. Record the
decision.

### 4. Handoff endings

Journey 3: *"Which roles should I hire first for my back office?"*
Journey 4: *"Which department has the most manual work left?"*

Same `useAskAgent()` + `'completed'` pattern as PRP 03 §6.

### 5. Flip the last two journey cards

`src/features/guide/data/journeys.ts`: `available: true` for
`hire-a-blueprint` and `read-the-map`. All four now live.

### 6. Epic cleanup

- **Delete the `__smoke` journey** and its i18n keys from both catalogs. PRP
  02 flagged this. Four real journeys now exercise every engine path
  `__smoke` covered — confirm that before deleting (anchored, unanchored,
  cross-route, click-to-advance) and say so in the status block.
- **Remove `__smoke` from `TourId`.** `anchors.test.ts` assertion 3 will
  fail on any stale key, which is the intended safety net.
- Update `docs/GUIDE.md`'s tour-id list to the final four.
- Confirm `AGENTS.md`'s surfaces list mentions `/guide` (PRP 04 §6).

## i18n keys

~70 keys, both locales, minus the `__smoke` keys deleted.

```
guide.tours.hire-a-blueprint.name
guide.tours.hire-a-blueprint.summary
guide.tours.hire-a-blueprint.steps.<stepId>.title   // × 8
guide.tours.hire-a-blueprint.steps.<stepId>.body    // × 8
guide.tours.hire-a-blueprint.handoff.<n>
guide.tours.read-the-map.name
guide.tours.read-the-map.summary
guide.tours.read-the-map.steps.<stepId>.title       // × 8
guide.tours.read-the-map.steps.<stepId>.body        // × 8
guide.tours.read-the-map.handoff.<n>
```

Spanish first. **Both catalogs, both modes** — the copy is mode-neutral
(business and family share it, matching `agent-blueprint-hiring-flow`
decision 7), but verify the wording does not assume a company: "department"
reads fine in family mode, "back office" does not.

## Verification Plan

### Automated

```bash
npm run typecheck
npm run test        # anchors.test.ts now covers ~22 anchors across 5 features
npm run i18n:lint
npm run build
npm run validate:autonomy   # untouched by this PRP, but it gates CI — keep it green
```

`anchors.test.ts` assertion 2 (no orphan `data-tour`) and assertion 3 (no
stale i18n keys) are what prove the `__smoke` deletion was complete.

### Manual (browser required)

1. As `member`: `hire-a-blueprint` is absent from the hub, and
   `?tour=hire-a-blueprint` does nothing.
2. As owner: step 6 spotlights Hire; the body warns a draft agent will be
   created; clicking creates it and advances; step 7 lands on the review
   screen.
3. A blueprint already reading **filled**: Hire is hidden, and the tour
   handles the missing anchor without a spotlight over nothing (PRP 02 §4's
   fallback).
4. Map journey: dive and rise both work; the coach mark tracks the wheel's
   rotation rather than floating detached.
5. **SVG `scrollIntoView` guard** — steps 4 and 6 do not throw.
6. Step 6 opens the same `JobDrawer` the board opens, showing the same state.
7. `family` mode: both journeys read correctly, no business-only vocabulary.
8. `?tour=__smoke` is gone.
9. Both themes, both locales, mobile card stack.

### Epic-level acceptance (do this once, here, at the end)

All four journeys walked end to end, **both themes, both locales, desktop and
mobile, and once as a genuine `member` session.** This is the browser
click-through every epic in this repo's history has flagged as unverifiable —
for this feature it is not a footnote, it is the acceptance criterion. Record
honestly in the status block what was and was not actually looked at.

## Deliberately out of scope for this PRP

- Journeys for `/draw3`, `/finanzas`, `/segundo-cerebro`, `/calendar`. Pure
  content on a proven engine — a follow-up epic if anyone asks.
- Any new engine capability beyond the tour-level gating generalization in
  §1.
- Account-backed progress (decision 7), analytics, video, screenshots.
