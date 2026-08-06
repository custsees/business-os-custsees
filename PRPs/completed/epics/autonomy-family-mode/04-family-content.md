# PRP 04 — Family content, es + en

> **Status: ✅ IMPLEMENTED (2026-08-04).** Fourth phase of the
> autonomy-family-mode epic. 7 commits on `epic/autonomy-family-mode-prp-04`,
> one per department batch (money → time → records → home → food → health →
> care), exactly the order the PRP specified.
>
> **Shipped:** all 56 staged jobs' `name` / `what_it_does` / `replaces` /
> `why_it_stays_human` (6 manual jobs only) / `ladder.{manual,assisted,
> autonomous}` / `how_to_run`, and all 41 skills' `name` / `description` /
> `requires`, in both locales. `npm run validate:autonomy` reports
> **84/84 jobs and 41/41 skills authored, both locales, 0 placeholder
> markers** — confirmed with `AUTONOMY_REQUIRE_FULL_COVERAGE=1` passing.
> That gate is now wired into `.github/workflows/ci.yml` (it previously ran
> nowhere in CI, not even without the gate), so a later PR can't silently
> reintroduce a placeholder.
>
> **Verified**: `npm run typecheck` / `build` / `i18n:lint` clean. All PRP 03
> invariants still hold — no always_on job acquired a non-empty `replaces`,
> `how_to_run`, or `ladder` rung during authoring. The manual
> "no 8-word run shared with `copy.{es,en}.json`" check the PRP flagged as
> not machine-enforced was actually automated here — a one-off script reused
> the validator's own shared-run algorithm against every business prose
> field flattened into one blob, checked every family field against it: 0
> violations across both locales. The drawer spot-check (no browser in this
> environment) was substituted with a structural simulation reading the
> real resolved `Job` objects via `buildCatalog('family').getJob(...)` for
> one manual staged job and one always_on job, both locales: the staged job
> shows real prose in all 8 fields with no placeholder/empty leakage; the
> always_on job shows its real name, its archetype-derived
> `why_it_stays_human`, and confirms `replaces`/`how_to_run`/`ladder` are
> genuinely empty strings, not placeholder markers.
>
> **Register note**: `how_to_run` for `money`, `time`, and `records` jobs
> names real, working paths this installation already has — `/finanzas` +
> the `statement-ingestion`/`finance-analyst` skills, the `agent-event.py`
> calendar pen, the `events-scout` cron, the Artificial Brain. `home`,
> `food`, `health`, and `care` mostly don't have an existing capability
> behind them yet, so their `how_to_run` fields are honest about what's
> still a conversation today (per the PRP's explicit instruction not to
> invent PRP 06 artifacts early). All 6 manual staged jobs'
> `why_it_stays_human` defend a genuine per-instance human judgment (privacy,
> money, medical, project spend, elder trust, food safety) rather than
> reading as leftover business register.
>
> **Depends on:** 03. **Blocks:** 07.

## Goal

Author every string a family catalog needs, in Spanish and English:
**84 jobs × 8 prose fields × 2 locales + ~40 skills × 3 × 2 ≈ 1,500 fields.**

## Inputs

- `src/features/autonomy/data/catalog.family.json` (PRP 03) — the structure
  being described. Do not change it here; if a job is wrong, fix PRP 03's file
  and re-run the validator.
- `src/features/autonomy/data/copy.{es,en}.json` — the business catalog's prose,
  as a **register and length reference only**.
- `scripts/validate-autonomy-catalog.mjs` — the coverage report is the progress
  meter.

## Design

### Batching — one department per commit

Seven batches of 12 jobs (8 staged + 4 always-on), both locales together:

| Batch | Department | Jobs |
|---|---|---|
| 1 | `money` | 12 |
| 2 | `time` | 12 |
| 3 | `records` | 12 |
| 4 | `home` | 12 |
| 5 | `food` | 12 |
| 6 | `health` | 12 |
| 7 | `care` | 12 |

Skills are authored alongside the first department that references them, so no
batch leaves a dangling `[content pending]` skill behind it.

**Order is deliberate.** `money`, `time` and `records` map onto capabilities
this installation already runs (finances, calendar, `events-scout`, Artificial
Brain), so their `how_to_run` values can name real, working commands. Doing them
first means the board shows genuine evidenced progress after batch 1 instead of
after batch 7 — and it surfaces any "we cannot actually describe how to run
this" problem while there is still time to reshape the catalog.

Both locales in the same commit. Authoring `es` for all 84 and then `en` for
all 84 means a half-finished pass renders the fallback marker
(`data/index.ts:130`, `es → en → [id]`) across a whole locale.

### Fields per job

From `LocaleCopy` (`data/index.ts:97-104`):

| Field | What it must say |
|---|---|
| `name` | Short, recognisable. What a person would call this |
| `what_it_does` | 1–2 sentences, concrete |
| `replaces` | The manual thing this removes. **Empty for always-on** |
| `why_it_stays_human` | Only for `autonomy: 'manual'` staged jobs. For always-on, the data layer substitutes the **archetype** text instead (`index.ts:223-232`) — do not author it per-job |
| `ladder.manual` / `.assisted` / `.autonomous` | The three rungs. **All empty for always-on** |
| `how_to_run` | Concrete operating instruction. **Empty for always-on** |

Skills: `name`, `description`, `requires`.

### Register

The business catalog is written for an operator running a company. The family
catalog is written for **someone running a household**, and the difference is
not just vocabulary:

- **Name the real thing.** "Renovar la receta de la alergia" beats "gestión de
  prescripciones". Household work has real names; use them.
- **`how_to_run` must be executable**, not aspirational. Where a real
  capability exists, name it: "sube el PDF a `/finanzas` y pídeme que lo
  procese con la skill `statement-ingestion`". Where none exists, say what a
  person does today — that honesty is what makes the autonomy ladder legible.
- **`why_it_stays_human` is the epic's most important prose.** It is the answer
  to "why not automate this too", and for a family the honest answer is usually
  not efficiency. Being at the recital *is* the job. Write these as if
  defending them, because that is what they are.
- **No corporate register.** No "stakeholders", no "leverage", no "optimise".
  A household does not have stakeholders.
- **es is the primary voice**, en is a real translation — not a source that `es`
  was translated from. `es` is this app's default locale; write it first per
  batch and let `en` follow.

### Provenance

Family content has **no source** (D9), so `checkProvenance` is skipped for this
catalog. That removes a guard rather than passing one — the standing rule still
applies: **do not paraphrase the business catalog's prose into a household
key.** `sales--icp-definition` reworded into `care--school-selection` would be
technically novel and substantively hollow. Family jobs are different jobs.

### Coverage gate

`scripts/validate-autonomy-catalog.mjs` reports per-locale coverage counting a
job "authored" only when at least one field is real prose and **no** field
holds a placeholder marker (`jobIsAuthored`). Always-on jobs count as authored
once they exist and carry no leftover placeholder — they are *correctly* empty.

Run after every batch; the number should climb 12 per commit per locale.

**The final commit of this PRP turns the gate on**: set
`AUTONOMY_REQUIRE_FULL_COVERAGE=1` in whatever runs `validate:autonomy` in CI,
so a later PR cannot reintroduce a placeholder. Do not enable it earlier — it
would fail every intermediate batch commit.

## Acceptance

- `npm run validate:autonomy` reports **84/84 jobs and ~40/40 skills authored in
  both locales**, zero placeholder markers.
- The same run with `AUTONOMY_REQUIRE_FULL_COVERAGE=1` passes.
- All PRP 03 invariants still hold — in particular no always-on job acquired
  `replaces`, `how_to_run` or a `ladder` rung during authoring. The validator
  catches this; it is the single most likely regression in this PRP.
- Spot-check in both locales at `/autonomia`: a staged job's drawer shows name,
  what-it-does, replaces, all three ladder rungs and how-to-run; an always-on
  job shows its archetype text and **no** empty ladder UI.
- `npm run typecheck`, `npm run build`, `npm run i18n:lint` clean.
- No string in `copy.family.*` shares an 8-word run with `copy.{es,en}.json`.
  Not machine-enforced (the provenance checker compares against the SkillTree
  source, not across catalogs) — spot-check it, and say in the status block
  that it was a manual check.

## Out of scope

- Structural changes to `catalog.family.json` (PRP 03 — go back and fix there).
- UI strings in `src/messages/{es,en}.json` — this PRP writes catalog copy only.
- Fleet artifacts named in `how_to_run` that do not exist yet (PRP 06). Where a
  job's real answer depends on an artifact PRP 06 will create, describe the
  manual process and let PRP 06 revise that one field.
