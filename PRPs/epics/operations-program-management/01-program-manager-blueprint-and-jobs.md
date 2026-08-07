# PRP 01: `program-manager` blueprint + 5 Steering jobs (Operations)

> **Epic:** Operations — Program Management (`program-manager` blueprint)
> **Status:** Proposed — not started
> **Dependencies:** none beyond what's already shipped (`agent-blueprint-taxonomy`,
> `agent-blueprint-hiring-flow`)

## Goal

Add one new blueprint (`program-manager`) and five new staged jobs to the
`operations` department in the business catalog, in a new `Steering` group,
with full bilingual copy, and raise the validator's frozen expected counts to
match. Pure content — no component, route, or migration changes (see epic
README's consumer audit for why nothing else needs touching).

## Files to modify

- `src/features/autonomy/data/catalog.json` — add `"program-manager"` to the
  `blueprints[]` array; append 5 job entries to `jobs[]`.
- `src/features/autonomy/data/copy.es.json` — add `blueprints["program-manager"]`
  and `jobs["operations--*"]` (×5) entries.
- `src/features/autonomy/data/copy.en.json` — same, English.
- `scripts/validate-autonomy-catalog.mjs` — raise `BUSINESS_EXPECTED` per the
  table below.

No other file changes are expected. If implementation finds one is actually
needed, that's a real finding to report, not something to route around
silently (the epic README's consumer audit could be wrong).

## Catalog data to add

`catalog.json`, `blueprints[]` — insert `"program-manager"` (array is not
alphabetically sorted in the current file — append at the end, matching how
`software-dev-department`'s 12 blueprints were appended rather than
re-sorting the whole array and generating a huge diff).

`catalog.json`, `jobs[]` — append these 5 (field order matching existing
entries: `id, department, group, icon, autonomy, wave, stage, presentation,
archetype, blueprint, tools`):

```json
{ "id": "operations--milestone-tracking", "department": "operations", "group": "Steering", "icon": "CalendarClock", "autonomy": "autonomous", "wave": 2, "stage": "Capture", "presentation": "staged", "archetype": null, "blueprint": "program-manager", "tools": [] }
{ "id": "operations--dependency-mapping", "department": "operations", "group": "Steering", "icon": "Waypoints", "autonomy": "assisted", "wave": 2, "stage": "Capture", "presentation": "staged", "archetype": null, "blueprint": "program-manager", "tools": [] }
{ "id": "operations--risk-register", "department": "operations", "group": "Steering", "icon": "AlertTriangle", "autonomy": "assisted", "wave": 3, "stage": "Generate", "presentation": "staged", "archetype": null, "blueprint": "program-manager", "tools": [] }
{ "id": "operations--sprint-planning", "department": "operations", "group": "Steering", "icon": "ListChecks", "autonomy": "assisted", "wave": 3, "stage": "Generate", "presentation": "staged", "archetype": null, "blueprint": "program-manager", "tools": [] }
{ "id": "operations--capacity-allocation", "department": "operations", "group": "Steering", "icon": "Gauge", "autonomy": "assisted", "wave": 4, "stage": "Orchestrate", "presentation": "staged", "archetype": null, "blueprint": "program-manager", "tools": [] }
```

(Epic README's placement rationale explains the wave/autonomy choices; revise
here if authoring the copy surfaces a better fit — this table is a strong
starting point, not untouchable.)

## Bilingual copy to author

Each job needs, in both `copy.es.json` and `copy.en.json`'s `jobs` object:
`name`, `what_it_does`, `replaces`, `why_it_stays_human` (empty string —
these 5 are never `autonomy: manual`, so per `index.ts:234` this field is
always `''` regardless of what's authored), `ladder.{manual,assisted,autonomous}`,
`how_to_run`. Model shape and voice on `operations--status-updates`
(`copy.en.json`) — concrete, no marketing adjectives, the `replaces` field
names the actual manual drudgery being removed, `how_to_run` is a single
practical sentence, not a feature list.

Content brief per job (for whoever authors — not final prose):

- **`milestone-tracking`**: keeping a shared view of what's due when across
  a multi-workstream engagement, and catching drift before a client asks
  "wait, weren't we supposed to ship X by now." Replaces: a spreadsheet
  someone forgets to update. Ladder should show manual→assisted→autonomous
  the same shape as `status-updates`'s (someone reconstructs from memory →
  drafted from real signals → runs on its own with humans only softening bad
  news) — the tracking version of the same idea, applied to dates instead of
  narrative status.
- **`dependency-mapping`**: which workstreams/tasks are blocked on which
  others, surfaced automatically instead of discovered in a standup. Assisted
  rung because ambiguous or cross-team dependencies still need a human to
  confirm they're real before they're treated as blocking.
- **`risk-register`**: a maintained log of what could go wrong on an
  engagement and its current mitigation state. Assisted, not autonomous or
  always_on — an agent can maintain/update entries against real signals, but
  *identifying* a genuinely new risk stays a human read, which is why this
  never reaches `autonomous` in the ladder's top rung either (word the
  autonomous rung as "flags candidates for a human to confirm," not "runs
  unattended").
- **`sprint-planning`**: turning a backlog + team capacity into an actual
  plan for the next cycle. Assisted — an agent can draft an allocation from
  real data, a person commits to it.
- **`capacity-allocation`**: deciding how much bandwidth each initiative or
  person actually has left, continuously, instead of finding out someone's
  overcommitted after the fact. Contrast explicitly (in `why_it_stays_human`-adjacent
  framing, even though this field is empty for non-manual jobs — put the
  contrast in `ladder.assisted` instead) with `operations--scope-trade-off-calls`
  (always_on, stays human forever): this job's *inputs* — utilization,
  commitments — can be assembled by an agent; the allocation *call* stays a
  human read on trade-offs, same distinction the epic README draws.

`program-manager` blueprint copy (`blueprints["program-manager"]`, both
locales): `name` ("Program Manager" / "Gestor de Programa" — per the original
ask), `description` (one sentence, matching the terseness of e.g.
`delivery-status-reporter`'s "Gets progress in front of a client before they
think to ask for it."), `requires` — **must be non-empty** (every one of the
90 existing blueprints is; see epic README) — something like "No new
integrations — built on the same task/project tools every agent already has."

## Provenance guard

New job/blueprint ids don't exist in `docs/skilltree-reference/skilltree-reference/skilltree_jobs_canonical.json`
(operations' PM jobs weren't part of that source), so `checkProvenance` skips
them automatically (`sourceById.get(job.id)` returns `undefined` for an id
absent from the source map) — same mechanism that already let
`software-dev-department`'s 24 jobs through with 0 provenance issues. Confirm
by running `npm run validate:autonomy` and reading its provenance line, not
by assuming.

## Validator changes

`scripts/validate-autonomy-catalog.mjs`'s `BUSINESS_EXPECTED` — apply exactly
the epic README's table:

```js
const BUSINESS_EXPECTED = {
  departments: 8,
  jobs: 198,               // was 193
  blueprints: 91,          // was 90
  byAutonomy: { autonomous: 108, assisted: 49, manual: 41 },   // was 107/45/41
  byPresentation: { staged: 166, always_on: 32 },              // was 161/32
  byDepartment: {
    sales: 26, deals: 28, marketing: 27, operations: 28,       // was 23
    intelligence: 21, customer: 18, 'back-office': 22, 'software-dev': 28,
  },
  alwaysOnPerDepartment: 4,
  deptAutonomy: {
    // ...unchanged for every department except:
    operations: { autonomous: 12, assisted: 11, manual: 5 },   // was 11/7/5
    // ...
  },
}
```

If the final authored autonomy split differs from the epic README's proposed
table (a real content decision made while writing the ladder copy — e.g.
`milestone-tracking` turning out to read better as `assisted` than
`autonomous`), recompute every affected number from the actual data, the way
`software-dev-department`'s PRP 02 did (run `validate:autonomy`, read its
computed counts, transcribe those — not hand arithmetic that can drift from
what was actually authored).

## Acceptance criteria

- `catalog.blueprints` has 91 entries including `program-manager`.
- `catalog.jobs` has 198 entries; the 5 new ones all have
  `department: "operations"`, `group: "Steering"`, `presentation: "staged"`,
  `archetype: null`, `blueprint: "program-manager"`.
- Both `copy.es.json` and `copy.en.json` have complete, non-placeholder
  entries for `blueprints["program-manager"]` and all 5 `jobs["operations--*"]`
  ids — every prose field non-empty except `why_it_stays_human` (must be
  `''` for all 5, since none are `autonomy: manual`).
- `npm run validate:autonomy` with `AUTONOMY_REQUIRE_FULL_COVERAGE=1` passes
  for both catalogs — 198/198 jobs and 91/91 blueprints covered in both
  locales, 0 invariant issues, 0 provenance issues, all 6 negative fixtures
  still pass (they're catalog-agnostic, shouldn't be affected, but the script
  runs them regardless).
- `npm run test` passes — `index.test.ts`'s 3 generic assertions hold for the
  new content with zero edits to that file.
- `npm run typecheck`, `npm run i18n:lint`, `npm run build` all pass.

## Verification commands

```bash
npm run typecheck
npm run test
npm run i18n:lint
AUTONOMY_REQUIRE_FULL_COVERAGE=1 npm run validate:autonomy
npm run build
```

Run `validate:autonomy` without the env var first while authoring (coverage
is informational until 100%, so partial content doesn't fail the run) —
switch to the CI-matching `AUTONOMY_REQUIRE_FULL_COVERAGE=1` form as the
final check before considering this done.

## Manual verification (flag, don't skip silently)

No browser available in this environment — same standing gap every autonomy
epic here has flagged. Before calling this done in a real session with a
browser:

- `/autonomia?dept=operations` — confirm a new `Steering` column/group
  renders with 5 job cards, correctly laddered.
- `/autonomia?view=blueprints` — confirm `program-manager` appears, status
  "open" (no fleet coverage), drawer shows all 5 owned jobs.
- `/autonomia?view=map` (SkyView → dive into Operations) — confirm the fan
  view's 6th group slice renders without visual overlap (the existing 5
  staged-work groups top out around 4-10 jobs each; 5 jobs in `Steering` is
  well within that range).
