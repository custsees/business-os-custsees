# PRP 02 — Canonical data layer

> **Status: ✅ IMPLEMENTED (2026-08-01), merged to `main` via PR #24.** Second
> phase of the autonomy-map epic (see `README.md`). Everything downstream
> reads through this module.
>
> **Verified**: `npm run validate:autonomy` passes every §3 invariant and
> fixture count (165 jobs, 94/35/36 by autonomy, 137/28 by presentation, 78
> skills, all per-department totals) plus all 6 negative fixtures rejected
> correctly. The accessors module was standalone-compiled and smoke-tested
> directly (not just typechecked) against every documented behaviour —
> `getJobs()` counts, the Customer department's 18/4 split, the fallback
> es→en→id marking. One deviation from the original design, noted at
> implementation time: the per-job `name_key` field in the original spec text
> turned out redundant with `id` (which already keys `copy.jobs`), so it was
> dropped rather than built.
>
> **Depends on:** 01. **Blocks:** 04, 05, 06, 07.
> Runs in parallel with 03 (content) — this PRP defines the shape and ships a
> structurally complete catalog; 03 replaces the prose.

## Goal

One typed module through which the app loads all departments, jobs and skills,
with a **build-time validator** that fails loudly on invalid data instead of
silently at render. This is reference §3 (schema + invariants + verified
totals) and reference §4's "seed" half, implemented as versioned repo content
per decision D12.

## Inputs (read these, cite sections)

- `docs/skilltree-reference/skilltree-reference/CLAUDE_CODE_BUILD_REFERENCE.md`
  **§3** (schema, the five invariants, the verified totals table, "the trap
  that caught the original"), **§4** (match key / conflict rule / re-import).
- `docs/skilltree-reference/skilltree-reference/skilltree_jobs_canonical.json`
  — the source data: `stages[4]`, `autonomy_levels[3]`,
  `human_edge_archetypes{5}`, `departments[7]`, `skills[78]`, `jobs[165]`.
- Epic `README.md` §"Verified ground truth" and §"Testing gap".

## Design

### File layout — structure and prose are separate files

```
src/features/autonomy/data/
├── catalog.json        ← structure only. The fixture counts live here.
├── copy.es.json        ← prose, keyed by job id / skill id
├── copy.en.json
└── index.ts            ← typed loader + accessors
```

**Why the split** (this is the one non-obvious design call in this PRP):
prose is ~2,000 authored strings across two locales (PRP 03) and will land in
seven batches over days; structure is 165 rows that must be right on day one
because every count, every test and every view keys off it. Keeping them in one
file means every copy edit re-diffs the structural data and every partial
translation blocks the views. Split, PRP 05 can build against complete
structure and whatever prose exists, and a missing translation degrades to the
other locale rather than to a broken board.

`catalog.json` (per job): `id`, `department`, `group`, `name_key`, `autonomy`,
`wave`, `stage`, `presentation`, `archetype`, `skills[]`, `tools[]`.
`copy.{locale}.json`: `jobs: { [id]: { name, what_it_does, replaces,
why_it_stays_human, ladder: {manual, assisted, autonomous}, how_to_run } }`,
`skills: { [id]: { name, description, requires } }`, `departments`, `stages`,
`archetypes`.

### Types — reference §3 verbatim

```ts
export type Autonomy     = 'manual' | 'assisted' | 'autonomous'
export type Presentation = 'staged' | 'always_on'
export type Wave         = 1 | 2 | 3 | 4 | null

export interface Department { id: string; name: string; color: string; sub: string }
export interface Stage      { wave: 1|2|3|4; name: string; sub: string }
export interface Skill      { id: string; name: string; description: string; requires: string }

export interface Job {
  id: string; department: string; group: string; name: string
  autonomy: Autonomy; wave: Wave; stage: string | null
  presentation: Presentation; archetype: string | null
  what_it_does: string; replaces: string; why_it_stays_human: string
  ladder: { manual: string; assisted: string; autonomous: string }
  current_rung: Autonomy      // === autonomy; kept for reference parity
  skills: string[]; skill_names: string[]; tools: string[]; how_to_run: string
}
```

`department` stays the canonical **id** (`'sales'`, `'back-office'`), not the
display name — the source JSON uses display names (`"Sales"`) and that is a
join key waiting to break on translation. Normalize at import time and record
it as a deviation from the source file.

### Accessors — no framework imports in this module

```ts
getDepartments(): Department[]
getStages(): Stage[]
getSkill(id, locale): Skill | undefined
getJob(id, locale): Job | undefined
getJobs(locale, filter?: JobFilter): Job[]        // includes always_on BY DEFAULT
getJobsByDepartment(deptId, locale, filter?): Job[]
getCounts(): CatalogCounts                        // for the progress/legend UI
```

```ts
interface JobFilter {
  presentation?: Presentation      // omitted ⇒ BOTH. Never a silent default.
  autonomy?: Autonomy
  wave?: 1|2|3|4
}
```

**Invariant, enforced by the API shape and by review:** there is no accessor
that quietly excludes `always_on`. Reference §3's "trap that caught the
original" — the source's own summary copy has wrong counts on three of seven
departments because always-on jobs live in a second array — is a filtering bug,
not a data bug, so the defence belongs in the accessor signature.

Locale resolution: `copy.es.json` → fall back to `copy.en.json` → fall back to
the job id. Never render an empty string where prose is expected; a missing
translation must be *visibly* missing, not invisibly blank.

### Validator — `scripts/validate-autonomy-catalog.mjs`

A runnable node script (see the epic README's "Testing gap" — the app half has
no test runner, and this epic is not entitled to pick one). Exit non-zero with
a specific message on any failure. Asserts:

**Reference §3's five invariants**

1. `wave === null` ⟺ `presentation === 'always_on'` ⟺ `stage === null`
2. `always_on` ⇒ `autonomy === 'manual'` **and** `archetype !== null`
3. `always_on` ⇒ empty `ladder`, `replaces`, `how_to_run`, `skills`
4. every id in `job.skills` resolves in `skills[]`
5. `job.id` is unique

**Reference §3's verified totals** (the fixture counts)

| Assertion | Expected |
|---|---|
| departments | 7 |
| jobs | 165 |
| autonomy: autonomous / assisted / manual | 94 / 35 / 36 |
| presentation: staged / always_on | 137 / 28 |
| skills | 78 |
| per department | Sales 26 · Deals 28 · Marketing 27 · Operations 23 · Intelligence 21 · Customer 18 · Back Office 22 |
| always_on per department | 4 each (28 total) |
| chart spec §8 per-department × autonomy | Sales 19/3/4 · Deals 19/4/5 · Marketing 18/5/4 · Operations 11/7/5 · Intelligence 12/4/5 · Customer 5/6/7 · Back Office 10/6/6 |

**Negative cases** (the validator must reject, proven by fixtures under
`scripts/fixtures/autonomy-invalid/`): null wave with `presentation: 'staged'`;
unknown skill id; duplicate job id; `always_on` job with `autonomy !== 'manual'`;
`always_on` job with a non-empty ladder; a `copy.*.json` key referencing a job
id absent from `catalog.json`.

**Coverage report** (informational, not a failure): how many jobs/skills have
prose in each locale. PRP 03 uses this to track its seven batches, and PRP 08's
acceptance turns "100% in both locales" into a hard gate at the end.

Wire it into `package.json` as `"validate:autonomy"` and call it from the
epic's ship pipeline. Do not add it to `npm run build` — a content author
should get a fast, specific failure, not a mysterious build break.

### Re-import behaviour (reference §4)

The catalog is repo content, so "re-import" is a git diff, and idempotency is
free. The rule that still matters: **overlay rows (PRP 04) reference jobs by
id and must tolerate an id disappearing.** Regenerating the catalog with
changed ids is a breaking change and requires a mapping note in the PR — the
validator prints removed/added ids against the previous committed catalog so
that is visible in review rather than discovered in production.

## Files

- `src/features/autonomy/data/catalog.json` — new (generated once from
  `skilltree_jobs_canonical.json`, then owned here).
- `src/features/autonomy/data/copy.{es,en}.json` — new (structure complete,
  prose provisional until PRP 03).
- `src/features/autonomy/data/index.ts` — new (types + accessors).
- `src/features/autonomy/types/index.ts` — extend with catalog types.
- `scripts/validate-autonomy-catalog.mjs` — new.
- `scripts/fixtures/autonomy-invalid/*.json` — new (negative cases).
- `package.json` — `"validate:autonomy"` script.

## Acceptance criteria

- [ ] All counts in the table above pass, run as `npm run validate:autonomy`.
- [ ] All five §3 invariants pass; each of the six negative fixtures fails with
      a message naming the specific job id and rule.
- [ ] `getJobs(locale)` returns **165**; `getJobs(locale, { presentation:
      'staged' })` returns **137**; `{ presentation: 'always_on' }` returns
      **28**. No accessor exists that returns 137 by default.
- [ ] `getJobsByDepartment('customer', locale)` returns 18, of which 4 are
      `always_on` — the department the source's own copy gets wrong.
- [ ] Every `job.skills` entry resolves to a `Skill`; `skill_names` is derived,
      never stored twice.
- [ ] Missing prose in `es` falls back to `en` and is visibly marked, never
      rendered as an empty string.
- [ ] No `any`. No React/Next import anywhere in `data/`.
- [ ] `npm run typecheck`, `npm run build` clean.

## Verification

1. `npm run validate:autonomy` — expect a clean run plus the coverage report.
2. `node -e` one-liners asserting each accessor count, matching the table.
3. Deliberately corrupt a copy of `catalog.json` (drop a skill id, duplicate a
   job id) and confirm the validator names the offending row.
4. Diff the generated `catalog.json` against `skilltree_jobs_canonical.json`
   and confirm the only intentional deltas are: department ids normalized,
   prose moved to `copy.*`, `skill_names` dropped as derived.

## Out of scope

The rewritten prose (PRP 03 — this PRP ships structure plus whatever text is
needed to render, clearly marked as provisional). Persisted per-installation
state (04). Any rendering (05). The MAP's `functions`/`intro` fields, which
only the deferred MAP epic needs.
