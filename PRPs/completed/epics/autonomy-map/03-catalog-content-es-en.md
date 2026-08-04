# PRP 03 — Catalog content, es + en

> **Status: ✅ IMPLEMENTED (2026-08-01), merged to `main` via PR #25.** Third
> phase of the autonomy-map epic (see `README.md`). Closes the licensing risk
> in reference §9 — the one item that document says must be settled before
> any data layer ships.
>
> **Shipped as 7 commits, one per department**, per the plan below — each
> validated before the next started. **Coverage: 165/165 jobs + 78/78 skills,
> 100% in both locales**, `AUTONOMY_REQUIRE_FULL_COVERAGE=1` hard gate passes.
> The validator's provenance check (extended beyond this PRP's original scope
> — added here rather than deferred, since content and enforcement landed
> together) caught real overlaps in every single batch: 60 → 39 → 24 → 50 →
> 17 → 30 → 38 issues across Sales/Deals/Marketing/Operations/Intelligence/
> Customer/Back Office respectively — it tracks how quotable each
> department's source phrasing is, not a smooth learning curve, and all were
> individually rewritten and re-verified. One real gap found and fixed while
> closing out coverage: Sales' skill list had been hand-transcribed instead of
> extracted programmatically like every later department, and silently
> dropped `social-prospecting-specialist` — caught by the 100%-coverage check
> itself, not by inspection, and fixed before merge.
>
> **Depends on:** 02 (the file shape and the validator).
> **Runs in parallel with:** 04, 05, 06. **Blocks:** 08's final gate.

## Goal

Replace every line of borrowed prose with our own, in **both locales**, for all
165 jobs, 78 skills, 7 departments, 4 stages and 5 archetypes. Decision D3: we
keep the *structure* (departments, groups, stages, autonomy levels, the ladder
concept, the job names as concepts) and regenerate the *copy*, because this is
a white-label product that gets cloned per client and third-party marketing
prose has no business travelling with it.

This is not a translation job. `copy.es.json` and `copy.en.json` are both
originals — Spanish is this app's default locale and its copy should read as
though it was written first, not converted.

## Inputs

- `src/features/autonomy/data/catalog.json` (PRP 02) — the structure to write
  against. **Never edited by this PRP.**
- `docs/skilltree-reference/skilltree-reference/skilltree_jobs_canonical.json`
  — the source, used as a **brief**: what each job means, what it replaces, how
  the three rungs differ. Read it to understand the job; do not paraphrase it
  sentence by sentence.
- `docs/skilltree-reference/skilltree-reference/source-extracts/*.md` — the
  human-readable per-lane extracts, same purpose.
- `CLAUDE_CODE_BUILD_REFERENCE.md` **§3** (which fields exist per
  presentation), **§9** (the licensing risk this PRP closes).
- `skilltree_chart_rebuild_spec.md` **§7** (which sections the drawer shows per
  autonomy level — that is what determines which fields actually need prose)
  and **§8**'s `HUMAN_EDGE` note: five archetype strings cover all 28 always-on
  jobs, so `why_it_stays_human` is **generated from the archetype**, not
  authored 28 times.

## Design

### What gets written, per job

| Field | Staged jobs (137) | Always-on jobs (28) | Length target |
|---|---|---|---|
| `name` | ✓ | ✓ | 2–4 words |
| `what_it_does` | ✓ | ✓ | 1 sentence, ≤ 180 chars |
| `replaces` | ✓ | — (empty per §3 invariant 3) | 1–2 sentences, names the cost of the status quo |
| `why_it_stays_human` | only for `autonomy: 'manual'` staged jobs (8) | derived from `archetype` | 1–2 sentences |
| `ladder.{manual,assisted,autonomous}` | ✓ | — (empty per invariant 3) | 1 sentence each, and they must *differ in kind*, not in adjective |
| `how_to_run` | ✓ | — (empty per invariant 3) | 2–4 sentences, concrete and actionable |

Plus: 78 skill `name` + `description` + `requires`, 7 department `name` + `sub`,
4 stage `name` + `sub`, 5 archetype strings.

**Total authored strings ≈ 137×7 + 28×3 + 78×3 + 32 ≈ 1,330 per locale**,
~2,660 across both. Not 2,000×2 — the invariants zero out four fields on 28
jobs and archetypes collapse 28 human-edge strings into 5.

### The ladder is the thing to get right

Reference chart-spec §7: *"If you rebuild only one thing faithfully, make it
this."* A ladder rung is not "the same task but better" — the three rungs must
describe genuinely different operating models:

- **manual** — what it looks like when a person does the whole thing, written
  honestly enough that a reader recognizes their own company in it.
- **assisted** — AI produces, a human approves. Name the approval step.
- **autonomous** — it runs unattended. Name what closes the loop (what data
  feeds back, what triggers it, what happens when it fails).

A rung that could be swapped between two jobs without anyone noticing is a
failed rung. This is the review bar.

### House voice

- Match the product's existing register: direct, concrete, no marketing
  superlatives. The nearest in-repo examples are `docs/FINANCES.md` and the
  skill prompts under `daemon/skills/` — read one before writing.
- **No sales CTA copy.** The source ends every drawer with "Book a call"; ours
  ends with what to do next yourself, or the "build this job" action (PRP 07).
- Spanish is not a translation of English. Where an idiom differs, both files
  say the right thing in their own language rather than the same thing twice.
- `·` as the source's separator is fine to keep; it is punctuation, not copy.

### Process — seven batches, one per department

| Batch | Department | Jobs | Review gate |
|---|---|---|---|
| 1 | Sales | 26 | owner reads all 26 `what_it_does` + 3 full ladders |
| 2 | Deals | 28 | same |
| 3 | Marketing | 27 | same |
| 4 | Operations | 23 | same |
| 5 | Intelligence | 21 | same |
| 6 | Customer | 18 | same |
| 7 | Back Office | 22 | same + the 78 skills, departments, stages, archetypes |

Each batch: generate `es` and `en` for that department, run
`npm run validate:autonomy` (its coverage report shows the batch landing), open
for review, apply corrections, commit. A batch is a commit, not a PR — the
whole PRP is one PR so the reviewer can see the voice hold across departments.

**Review is sampled, not exhaustive, and the sampling is stated up front**: all
`what_it_does` (they are one line each and they are what the card shows), plus
three complete jobs per department chosen by the owner. A reviewer asked to
read 1,330 strings reads none of them.

### Provenance guard

Add to the validator (PRP 02) a check that fails on any string appearing
verbatim in `skilltree_jobs_canonical.json` beyond a short allowlist of
unavoidable terms (job names that are simply the standard term for the thing —
"ICP Definition", "Lead Scoring" — plus department/stage names). This turns
"did we actually rewrite it?" from a promise into a gate. Sequences of ≥ 8
consecutive shared words are the trigger.

## Files

- `src/features/autonomy/data/copy.es.json` — rewritten.
- `src/features/autonomy/data/copy.en.json` — rewritten.
- `scripts/validate-autonomy-catalog.mjs` — add the provenance check and make
  the coverage report a hard 100% gate at the end of this PRP.
- `docs/skilltree-reference/README.md` — append a note that the reference pack
  is a **brief and a visual spec**, that no prose from it ships, and that the
  pack itself stays out of any client deployment.

## Acceptance criteria

- [ ] 165/165 jobs and 78/78 skills have complete prose in **both** locales;
      the coverage report is 100/100 and the validator gates on it.
- [ ] The provenance check passes: no run of ≥ 8 consecutive words shared with
      the source outside the allowlist, and the allowlist is short enough to
      read in one screen.
- [ ] §3's invariant 3 still holds after the rewrite — all 28 always-on jobs
      have empty `replaces`, `ladder` and `how_to_run`. (The easiest way to
      break this PRP is to helpfully fill them in.)
- [ ] All 8 manual **staged** jobs have `why_it_stays_human`; the 28 always-on
      ones derive theirs from 5 archetype strings, authored once.
- [ ] Spot check: pick any three jobs at random; their three ladder rungs
      describe different operating models, not the same one with adverbs.
- [ ] Neither locale contains a call-to-action to contact a vendor.
- [ ] `npm run validate:autonomy`, `npm run i18n:lint`, `npm run typecheck`
      clean.

## Verification

1. `npm run validate:autonomy` — 100% coverage, provenance clean.
2. Render the board (PRP 05, if landed) with `?locale=en` and `es` and read one
   full drawer in each, end to end, including the ladder.
3. `git diff --stat` on the two copy files should be ~100% rewritten, not
   patched.

## Out of scope

Any structural change to `catalog.json` — job ids, departments, groups, waves,
autonomy levels and skill links are PRP 02's and are frozen here. Any UI. Any
third locale. Marketing copy for the surface itself (nav label, empty states)
— those are ordinary `src/messages/*` strings owned by PRPs 01 and 05.
