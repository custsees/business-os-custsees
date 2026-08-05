# PRP 04: Reframe `CoverageView` as a Hiring Report

> **Epic:** Agent Blueprint Hiring Flow (`agent-blueprint-hiring-flow`)
> **Status:** Proposed
> **Dependencies:** None beyond the taxonomy epic itself (this PRP doesn't
> need 01–03 — it's a presentation change over existing catalog data plus the
> taxonomy epic PRP 03's explicit-link coverage)

---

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
