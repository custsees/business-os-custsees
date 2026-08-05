# PRP 03 — Family catalog structure

> **Status: ✅ IMPLEMENTED (2026-08-04).** Third phase of the
> autonomy-family-mode epic (see `README.md` §"The family catalog"). 2
> commits on `epic/autonomy-family-mode-prp-03`.
>
> **Shipped:** `catalog.family.json` (7 departments, 84 jobs — 56 staged + 28
> always_on, 41 skills), `copy.family.{es,en}.json` stubs, `buildCatalog`
> wired to the real family source (no longer aliasing business), 13 new
> lucide icons, and `validate-autonomy-catalog.mjs` restructured to check
> both catalogs with per-catalog `EXPECTED` blocks.
>
> **Verified**: `npm run typecheck` / `build` / `i18n:lint` /
> `validate:autonomy` all clean for **both** catalogs. `verify:catalog-seam`
> (business, byte-for-byte vs. the pre-seam singleton) still passes —
> touching the family source didn't perturb business. The new
> `unresolved-icon` validator rule was verified live: an unknown icon name
> injected into `catalog.family.json` fails the run naming the exact job and
> icon, then the file was restored via `git checkout` and re-verified clean.
> A standalone Node structural-render simulation (no browser in this
> environment — same substitute the prior epics used) imported the real data
> layer + `board-model.ts` / `progress.ts` / `match-skill-coverage.ts` /
> `department-color.ts` against `buildCatalog('family')` directly: all 7
> departments resolve their own literal colour (none falls through to
> `--muted`), all 56 staged + 28 always_on jobs land in the right board
> lanes, `computeProgress` totals 84, and `matchSkillCoverage` runs clean
> across all 41 skills with no fleet inventory wired yet (expected —
> PRP 06). The two deliberately cross-department skills resolve ownership
> correctly: `budget-analyst` → `money`, `reminder-dispatcher` → `time`. The
> map wheel itself (`Spokes`/`DepartmentHub`/`useMapEngine`) was not
> separately re-verified for family's `deptCount=7` — that path is identical
> to business's already-shipped, already-working 7-department case, and
> PRP 02's math simulation already proved the geometry is correct for
> arbitrary counts.
>
> **Two decisions worth flagging:**
> - **`records`' colour is `#6366F1` (indigo), not the sketched `#94A3B8`.**
>   That slate reads too close to `--muted` in dark mode (RGB distance ~19 —
>   the same "reads as disabled" failure PRP 02 warned about); indigo clears
>   both themes by >85. Chosen here per the PRP's own instruction to pick a
>   different hue if the provisional one fails the check.
> - **Always_on jobs got real names now, not placeholders.** The validator's
>   own `jobIsAuthored` comment says it plainly: "nothing to author beyond
>   the name" — business's finished catalog confirms this (its always_on
>   entries hold empty `what_it_does`/`why_it_stays_human`/etc., never real
>   prose, forever). So all 28 always_on jobs ship with real bilingual names
>   (chosen to read as deliberate, per the epic's "human edge" framing) and
>   empty dead fields; the 56 staged jobs carry the `[content pending — PRP
>   04]` / `[contenido pendiente — PRP 04]` markers. Net effect: **job
>   coverage reports 28/84 (33%), not the acceptance criterion's literal
>   "~0%"** — but it's the correct number given the validator's own designed
>   behaviour, not a bug. Skill coverage is genuinely 0/41 (0%), since skills
>   have no such "nothing to author" shortcut.
>
> **Depends on:** 01, 02. **Blocks:** 04.

## Goal

Ship `catalog.family.json` — **7 departments, 84 jobs, ~40 skills**,
structurally complete and passing every invariant — plus a validator that can
check two catalogs instead of one.

Structure only. Prose is PRP 04. This split is the same one the business
catalog used (PRPs 02/03 of the autonomy-map epic) and for the same reason:
structure must be right on day one because every count, every view and every
validator keys off it, while prose lands in batches over days.

## Inputs

- Epic `README.md` §"The family catalog" (the 7 departments), §0.3 (invariants),
  D2/D4/D5/D9/D10.
- `src/features/autonomy/data/catalog.json` — the business catalog, as a shape
  reference. **Do not copy its content.**
- `scripts/validate-autonomy-catalog.mjs` — the whole file.
- `src/features/autonomy/data/index.ts` — `RawCatalog` / `RawJob` types.

## Design

### File layout

```
src/features/autonomy/data/
├── catalog.json           ← business, unchanged
├── copy.es.json           ← business, unchanged
├── copy.en.json           ← business, unchanged
├── catalog.family.json    ← NEW (this PRP)
├── copy.family.es.json    ← NEW (stub here, authored in PRP 04)
└── copy.family.en.json    ← NEW (stub here, authored in PRP 04)
```

`buildCatalog(mode)` (PRP 01) selects the pair. Same `RawCatalog` shape — no
schema change, no new fields. If family seems to need a field business does not
have, that is a signal the modelling is wrong; fix the modelling.

### Shape target

| | Business | Family |
|---|---|---|
| Departments | 7 | 7 |
| Jobs | 165 | **84** |
| — staged | 137 | **56** (8/dept) |
| — always_on | 28 | **28** (4/dept) |
| Skills | 78 | **~40** |
| Waves | 4 | 4 |
| Archetypes | 5 | 5 |

**On sparseness (D10):** 8 staged jobs spread over a 3 × 4 (autonomy × wave)
grid leaves most cells with 0 or 1 job, against business's ~19.6 per
department. The board will look emptier and **that ships as-is.** A household
has fewer distinct processes than a company; inventing jobs to fill cells would
produce content nobody recognises, which is worse than an honest gap. If the
board reads as broken rather than sparse, that is an *empty-cell presentation*
problem (`board/EmptyCell.tsx`), not a reason to pad the catalog.

### Departments

Ids are stable keys — renaming one orphans its state rows
(`docs/AUTONOMY-MAP.md` §"Changing an ID"). Fix them now:

| id | color | Covers |
|---|---|---|
| `home` | `#FF9D5C` | maintenance, repairs, supplies, seasonal |
| `money` | `#FACC15` | budget, bills, statements, taxes |
| `food` | `#5EEAD4` | meal planning, groceries, nutrition |
| `health` | `#FB7185` | appointments, meds, insurance, records |
| `care` | `#A78BFA` | school, activities, elders, pets |
| `time` | `#7DD3FC` | calendar, travel, events |
| `records` | `#94A3B8` | documents, subscriptions, devices |

`#94A3B8` is provisional — PRP 02 requires it to be distinguishable from
`--muted` in both themes. If it fails that check, pick another hue **here** and
update both files together.

### Job ids

Namespaced `<department>--<slug>`, matching the business convention
(`sales--icp-definition`). This matters beyond tidiness: PRP 05 scopes state
rows by catalog, but the namespace is what makes a stray cross-catalog row
obviously wrong rather than a silent collision.

### Groups

Each department needs 3–5 `group` values — the function clusters the board's
lane rails and the map's fan use. Business runs 6–10 groups per department;
family should run fewer, matching its smaller job count. Sketch:

- `home` — Maintenance, Supplies, Seasonal
- `money` — Budget, Bills, Statements, Taxes
- `food` — Planning, Shopping, Cooking
- `health` — Appointments, Medication, Coverage
- `care` — School, Activities, Pets, Elders
- `time` — Calendar, Travel, Events
- `records` — Documents, Subscriptions, Devices

Plus the archetype-named groups the always-on jobs sit in (business does this:
`Strategy`, `Relationships`, `Quality`… appear as groups *and* archetypes).

### Always-on jobs — the invariant trap

Exactly 4 per department, 28 total. Each must be:

- `presentation: "always_on"`, `wave: null`, `stage: null`
- `autonomy: "manual"`
- `archetype`: one of Care / Judgment / Memory / Values / Presence
- `skills: []` — **empty**
- and in copy (PRP 04): empty `replaces`, empty `how_to_run`, empty `ladder`

This is where the business catalog's authors kept tripping (the reference calls
it "the trap that caught the original"). The validator catches all six
violations; run it early and often rather than authoring 28 jobs and then
discovering the shape is wrong.

Always-on jobs are the *human edge* — the things that stay manual on purpose.
For a family that is the genuinely load-bearing half: being at the recital,
knowing which grandparent needs a call, remembering why this house does
birthdays the way it does. These should read as deliberate, not as leftovers.

### Skills

~40, ids `kebab-case`, no department prefix (business skills are unprefixed
too: `icp-strategist`). Each staged job references 1–3.

`getSkillDepartment()` assigns a skill to the **first** job referencing it
(`data/index.ts:196`), so a skill spanning departments lands under a somewhat
arbitrary heading. Business has 4 such skills and ships them
(`docs/AUTONOMY-MAP.md`). Family will too; keep cross-department skills few and
deliberate.

Some family skills should map onto **artifacts that already exist** — that is
what makes coverage light up in PRP 06. Candidates:

| Family skill | Existing artifact |
|---|---|
| `statement-reader` | `statement-ingestion` skill |
| `budget-analyst` | `finance-analyst` skill |
| `local-events-finder` | `local-events-scout` skill |

Name them so the exact-match rule in `match-skill-coverage.ts` can fire, or
accept that they land as `planned` via fuzzy match. **Do not rename the
existing daemon skills to force a match** — those ids are referenced from
`agent_fleet_config` rows and would break the fleet.

### Icons

Every job needs an `icon` from `lib/icon-registry.ts` (extended in PRP 02).
Finalise the list from what this catalog actually uses and add the validator
rule below.

### Validator changes

`scripts/validate-autonomy-catalog.mjs` currently hardcodes one catalog path
and one `EXPECTED` block. Restructure:

```js
const CATALOGS = [
  {
    id: 'business',
    catalog: 'catalog.json',
    copy: { es: 'copy.es.json', en: 'copy.en.json' },
    expected: { /* the existing EXPECTED block, unchanged */ },
    provenanceSource: SOURCE_PATH,      // docs/skilltree-reference/…
  },
  {
    id: 'family',
    catalog: 'catalog.family.json',
    copy: { es: 'copy.family.es.json', en: 'copy.family.en.json' },
    expected: { /* frozen from this PRP's authored counts */ },
    provenanceSource: null,             // D9 — nothing to have copied from
  },
]
```

- `validateCatalog()` is already a pure `(catalog, copyByLocale) => Issue[]` —
  it needs no change, only a second invocation.
- `checkCounts()` takes its `expected` block as an argument instead of closing
  over the module constant.
- `checkProvenance()` is **skipped** when `provenanceSource` is null. Log that
  it was skipped and why — a silently-skipped integrity check is worse than no
  check, because the passing output implies it ran.
- **New rule** (from PRP 02): every job's `icon` must exist in the registry.
  Import the registry's key list, or duplicate it with a comment naming
  `icon-registry.ts` as the source of truth if importing TS from a `.mjs`
  script is awkward.
- The 6 negative fixtures are catalog-agnostic and keep running once, not
  per-catalog.
- Exit non-zero if **either** catalog fails.

`EXPECTED.family` is filled in from the authored data once it exists — that is
the point of the block. It is a **regression guard**, not a target: it catches
an accidental job deletion in a later PR, so it must be written down after the
content is final, not guessed before.

### Copy stubs

`copy.family.{es,en}.json` ship in this PRP with every job and skill key
present and the placeholder marker the validator recognises
(`[content pending — PRP 04]` / `[contenido pendiente — PRP 04]`, matching
`PLACEHOLDER_MARKERS`). Departments, stages and archetypes get **real** names
in both locales here — they are ~40 short strings, and PRP 02's colour work and
the map's hub labels need them.

This keeps the views renderable throughout PRP 04 and makes its coverage report
meaningful (`x/84 authored`).

## Acceptance

- `npm run validate:autonomy` passes **both** catalogs, and its output names
  each catalog separately with its own counts and coverage lines.
- The family provenance skip is logged explicitly, not silent.
- Family coverage reports ~0% (stubs) without failing — the hard gate is
  `AUTONOMY_REQUIRE_FULL_COVERAGE=1`, which PRP 04 turns on.
- All 6 negative fixtures still rejected.
- `buildCatalog('family').getCounts()` returns 7 / 84 / ~40.
- With family mode set in Settings, `/autonomia` renders a structurally
  complete board and map — 7 coloured departments, correct wheel geometry,
  placeholder prose visible as placeholders (not blanks).
- `npm run typecheck`, `npm run build`, `npm run i18n:lint` clean.

## Out of scope

- Job/skill prose (PRP 04).
- Deleting `ReservedModeNotice` (PRP 07) — until then, verify by temporarily
  bypassing it locally and say so in the status block.
- Fleet changes (PRP 06). Coverage will read mostly "unfulfilled" here; that is
  expected and not a defect at this stage.
