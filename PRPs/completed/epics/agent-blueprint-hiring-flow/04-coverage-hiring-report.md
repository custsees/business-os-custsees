# PRP 04: Reframe `CoverageView` as a Hiring Report

> **Epic:** Agent Blueprint Hiring Flow (`agent-blueprint-hiring-flow`)
> **Status:** ✅ Implemented (2026-08-05)
> **Dependencies:** None beyond the taxonomy epic itself (this PRP doesn't
> need 01–03 — it's a presentation change over existing catalog data plus the
> taxonomy epic PRP 03's explicit-link coverage)

---

## ✅ Implementation status (2026-08-05)

**`CoverageView.tsx` was not touched — it has no blueprint-coverage code to
reframe.** This PRP's own title, this file's §1, and `docs/AGENT-TAXONOMY.md`
itself all name that file, but the taxonomy epic's PRP 03 already found (and
documented) that `CoverageView.tsx` renders job-status/autonomy-level
progress bars with zero mention of `deployed`/`planned`/`unfulfilled` — that
vocabulary lives entirely in `BlueprintCoverageBadge.tsx` (the status pill)
and `BlueprintsView.tsx` (the filter pills + status counts). Confirmed again
here with a repo-wide grep before starting: `grep -rn "statusDeployed\|
filterDeployed\|..."` returns only those two files plus their i18n entries.
Reframed there instead — the third time this same doc-vs-code mismatch has
been caught and logged rather than propagated forward.

**Status mapping:** exactly as specified — `deployed`→filled, `planned`→in
progress, `unfulfilled`→open. The underlying `CoverageStatus` type/values
(`'deployed'|'planned'|'unfulfilled'`) are **unchanged data-layer
vocabulary** (`suggestBlueprintCoverage()`'s own model, and every internal
consumer — filtering, `BlueprintsView`'s `selectedStatus` state — still uses
it); only the i18n keys and displayed text were renamed:
`statusDeployed/Planned/Unfulfilled` → `statusFilled/InProgress/Open`,
`filterDeployed/Planned/Unfulfilled` → `filterFilled/InProgress/Open`,
`fulfilledBy` → `filledBy`. A repo-wide grep for every old key name after the
change returns nothing.

**Per-department rollup:** `computeHiringReport()` (new, in
`suggest-blueprint-coverage.ts`) groups every blueprint in the active catalog
by department and counts filled/in-progress/open, matching
`docs/AGENT-TAXONOMY.md` §4's own worked example format ("Back office: 11
positions. 2 filled, 3 in progress, 6 open."). Rendered as a new "Hiring
report" section at the top of `BlueprintsView.tsx`, above the existing
filter pills — an aggregate "all departments" line plus one line per
department. Layout is intentionally plain (a small card + list), matching
this PRP's own "exact visual treatment is a design call" note; cards/bars
were not pursued given no design input was available in this environment.

**Tests:** `computeHiringReport()` is exercised against the **real business
catalog** (`buildCatalog('business')`, no mocking) — verifying every one of
its 78 blueprints lands in exactly one department bucket summing to the
total, that deployed/planned/unfulfilled map to the right counters, and that
the "no department" bucket (`docs`' "General / Cross-functional" case) is
grouped rather than silently dropped. This is the first test in this repo's
new suite to exercise real production data rather than synthetic fixtures.

Verified: `npm run typecheck`, `npm run test`, `npm run i18n:lint`,
`npm run validate:autonomy`, `npm run build` — all green. Manual
cross-check of one department's filled/in-progress/open counts against
`suggestBlueprintCoverage()`'s per-blueprint output was not performed live
(no browser in this environment) — the vitest suite against real catalog
data is this PRP's substitute verification.

## Goal

Replace `CoverageView`'s `deployed`/`planned`/`unfulfilled` badge language
with the hiring-report framing `docs/AGENT-TAXONOMY.md` §4 describes:
per-department counts of filled / in-progress / open positions, matching the
doc's own worked example ("Back office: 11 positions. 2 filled, 3 in
progress, 6 open.").

## Detailed changes

### 1. Status mapping

- Explicit `blueprint_ids` link (taxonomy epic PRP 03) → **filled**
- Fuzzy suggestion only (taxonomy epic PRP 02's demoted `'planned'`) → **in
  progress**
- No link, no suggestion (`'unfulfilled'`) → **open**

### 2. Per-department rollup

`CoverageView.tsx` groups by department, rendering something close to the
doc's example line per department, plus (optionally) an overall total
across all departments. Exact visual treatment (cards, table, progress bars)
is a design call for whoever implements this — the decision log only fixed
the *language*, not the layout.

### 3. i18n

New `autonomy.blueprints.coverage.*` (or wherever the taxonomy epic's PRP 02
lands the renamed namespace) strings for "filled"/"in progress"/"open," both
locales, same copy in business and family mode per decision 7.

## Verification Plan

### Automated

```bash
npm run i18n:lint
npm run build
```

### Manual

1. Compare `CoverageView` before/after — confirm no leftover
   `deployed`/`planned`/`unfulfilled` string anywhere in the rendered UI or
   its i18n keys.
2. Confirm the per-department counts match reality: manually cross-check
   one department's filled/in-progress/open counts against its blueprints'
   actual coverage status.
