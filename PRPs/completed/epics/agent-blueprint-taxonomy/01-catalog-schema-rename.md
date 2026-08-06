# PRP 01: Catalog Schema Rename — `skills[]` → `blueprints[]`

> **Epic:** Agent Blueprint Taxonomy (`agent-blueprint-taxonomy`)
> **Status: ✅ IMPLEMENTED (2026-08-05).** Landed together with PRP 02 in one
> phase/PR — the two are coupled (this PRP's renamed catalog fields don't
> typecheck against the app until PRP 02 renames the consuming types), so
> splitting them across two merges would have put a red build on `main`
> between them.
>
> All 7 two-skill jobs resolved to the PRP's own recommended single owner (3
> business: `instagram-content-analyst`, `support-answerer`,
> `brand-visual-designer`; 4 family: `statement-reader`,
> `grocery-list-builder`, `travel-planner`, `subscription-tracker`) — no
> array fallback needed, confirming §10's "none present genuine
> co-ownership" call. Verified programmatically, not eyeballed: every job's
> id/department/group/autonomy/wave/stage/presentation/archetype/tools/icon
> is byte-identical before/after across all 249 jobs, and every nominated
> owner is confirmed present in that job's original two-skill set.
> `npm run validate:autonomy` (`AUTONOMY_REQUIRE_FULL_COVERAGE=1`): both
> catalogs 100% coverage both locales, all 6 fixtures passing under their
> renamed rule ids, provenance clean.
>
> **Dependencies:** None — first PRP in this epic

---

## Goal

Rename the catalog's top-level `skills[]` array to `blueprints[]`, and each
job's `skills[]` reference to a single-valued `blueprint` field, across both
catalogs and both locale copy files — a mechanical key rename, zero prose
changes. Bump `schema_version`. Update
`scripts/validate-autonomy-catalog.mjs` to match. Resolve the 7 jobs that
currently carry two skills.

## Ground truth (verified against the real files, 2026-08-05)

`catalog.json` / `catalog.family.json` top-level shape:

```json
{
  "schema_version": "1.0",
  "stages": [...],
  "departments": [{ "id": "sales", "color": "#FF9D5C" }, ...],
  "archetypes": [...],
  "skills": ["billing-manager", "brand-deal-producer", ...],
  "jobs": [
    {
      "id": "sales--icp-definition",
      "department": "sales",
      "group": "Targeting",
      "autonomy": "autonomous",
      "wave": 1,
      "stage": "Foundation",
      "presentation": "staged",
      "archetype": null,
      "skills": ["icp-strategist"],
      "tools": [],
      "icon": "Target"
    }
  ]
}
```

`skills` at the top level is a **flat array of id strings**. Each job's
`skills` is an array of 0, 1, or 2 of those ids. `copy.{es,en}.json` top
level is `{ departments, stages, archetypes, skills, jobs }`, where `skills`
is a **dict keyed by id** (`name`, `what_it_does`, `replaces`,
`why_it_stays_human`, `ladder`, `how_to_run`) and `jobs` likewise keyed by id.

The 7 jobs with two skills today (confirmed by reading both catalog files
directly, not inferred):

| Job id | Current `skills[]` |
|---|---|
| `marketing--competitor-analysis` | `instagram-content-analyst`, `tiktok-content-analyst` |
| `customer--faq-self-serve` | `support-answerer`, `help-content-writer` |
| `marketing--image-generation` | `brand-visual-designer`, `personal-brand-designer` |
| `money--spend-categorization` (family) | `statement-reader`, `budget-analyst` |
| `food--grocery-budget-tracking` (family) | `grocery-list-builder`, `budget-analyst` |
| `time--trip-budgeting` (family) | `travel-planner`, `budget-analyst` |
| `records--subscription-renewal-reminders` (family) | `subscription-tracker`, `reminder-dispatcher` |

`scripts/validate-autonomy-catalog.mjs` references the field in at least 6
places: `EXPECTED.skills` (both `BUSINESS_EXPECTED` and `FAMILY_EXPECTED`),
`skillSet = new Set(catalog.skills)`, the `always-on-nonempty-skills` rule,
the `unresolved-skill-id` rule, `skillsCovered`/`skillsTotal` coverage math,
and `checkProvenance`'s per-skill loop against the SkillTree source.

## Detailed changes

### 1. Nominate a single owner for each of the 7 two-skill jobs

Per `docs/AGENT-TAXONOMY.md` §10 decision log item 3 — every job gets exactly
one owning blueprint, no array fallback (none of the 7 present genuine
co-ownership). Concretely:

- `marketing--competitor-analysis`, `marketing--image-generation`: each pairs
  two platform/style-specific specialists (Instagram/TikTok;
  brand/personal). Recommend keeping the more general-purpose one as owner
  (`instagram-content-analyst`, `brand-visual-designer`) and dropping the
  platform-specific second id — or, if a reviewer judges the two are
  genuinely distinct jobs, split into two job entries instead of forcing one
  owner. That content call belongs to whoever runs this PRP, not to this
  document.
- `customer--faq-self-serve`: `support-answerer` is the job's primary verb
  (answering); `help-content-writer` is a downstream effect. Recommend
  `support-answerer`.
- The 4 family jobs each pair a domain specialist with `budget-analyst`
  (except the last, paired with `reminder-dispatcher`). Recommend the domain
  specialist as owner (`statement-reader`, `grocery-list-builder`,
  `travel-planner`, `subscription-tracker`) since `budget-analyst` /
  `reminder-dispatcher` already own dedicated jobs elsewhere in the catalog
  and would otherwise end up over-weighted.

### 2. Rename the field in both catalog files

- `catalog.json`, `catalog.family.json`: `skills` → `blueprints` (top-level
  array, values unchanged — still ids).
- `jobs[].skills` → `jobs[].blueprint` (string, not array) for all 165+84
  jobs, using the single-owner nominations from step 1 for the 7 affected.
  Always-on jobs keep the "nothing here" idiom the object already uses for
  `archetype: null` — propose `blueprint: null` rather than an empty string.
- Bump `schema_version` to `"1.1"`. **It is a JSON string, not a number**
  (`typeof` confirms `"1.0"`, and `src/features/autonomy/data/index.ts:103`
  types it `schema_version: string`) — writing a bare `1.1` typechecks as a
  number and breaks that interface. Note also that **nothing in the app,
  daemon, or validator reads this field** (the only `schema_version` readers
  in the repo belong to draw3/canvas, a different subsystem), so the bump is
  provenance for humans, not a runtime switch. Don't build migration logic
  around it.

### 3. Rename the field in both copy files, per locale

- `copy.es.json`, `copy.en.json`, `copy.family.es.json`,
  `copy.family.en.json`: `skills` → `blueprints` (dict key only — every
  name/description/ladder/how_to_run value underneath is untouched, ~119
  entries across both catalogs).

### 4. Update `scripts/validate-autonomy-catalog.mjs`

- `EXPECTED.skills` → `EXPECTED.blueprints` (both `BUSINESS_EXPECTED` and
  `FAMILY_EXPECTED`)
- `skillSet = new Set(catalog.skills)` → `new Set(catalog.blueprints)`
- Rule `always-on-nonempty-skills` → checks `job.blueprint` is null/absent
  instead of `job.skills.length > 0`; rename rule id to
  `always-on-nonempty-blueprint`
- Rule `unresolved-skill-id` → checks the single `job.blueprint` id resolves
  against `blueprintSet`; rename to `unresolved-blueprint-id`
- `skillIsAuthored`, `skillsCovered`, `skillsTotal` → `blueprintIsAuthored`,
  `blueprintsCovered`, `blueprintsTotal`
- `checkProvenance`'s skill loop → same logic, renamed variables, still walks
  `catalog.blueprints` against the SkillTree source's skill ids (the
  *source* data's own vocabulary doesn't change — only this repo's catalog
  does)
- Fixture directories under `scripts/fixtures/autonomy-invalid/` (e.g.
  `02-unknown-skill/`) encode the old rule names in their folder names;
  update each fixture's `catalog.json` content to match the new field names
  so it still exercises the intended rule. Renaming the folders themselves is
  optional — recommend doing it for consistency (`02-unknown-blueprint/`),
  but not load-bearing since the validator resolves fixtures by directory
  listing, not by name pattern.

## Verification Plan

### Automated

```bash
npm run validate:autonomy
```

Must pass for both catalogs at 100% authored coverage (both locales), all 6
negative fixtures still failing with the renamed rule ids, and the
provenance check clean.

### Manual

1. Diff `catalog.json`/`catalog.family.json` before/after — confirm every
   job's `id`, `department`, `autonomy`, `wave`, `stage`, `presentation`,
   `tools`, `icon` are byte-identical; only `skills`→`blueprint` changed.
2. Confirm the 7 nominated single-owner jobs match a human-reviewed decision,
   not just "whichever came first alphabetically."
3. Confirm `autonomy_job_state.job_id` values (Supabase, both catalog scopes)
   still resolve — job ids are untouched by this PRP, so existing board state
   must be unaffected.
