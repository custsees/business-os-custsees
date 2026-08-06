# EPIC: Agent Blueprint Taxonomy (`agent-blueprint-taxonomy`)

> **Status: ✅ COMPLETE (2026-08-05).** All 4 PRPs shipped: the user-visible
> word collision is fixed, coverage is derived fact for any agent that
> declares it, and the evidence-link schema now covers every Action kind the
> catalog's own model recognizes.
> **Prerequisites:** `docs/AGENT-TAXONOMY.md` (decision record, resolved 2026-08-05)
> **Out of scope:** the hiring flow (follow-on epic, not scoped here) and the `public.agents` rename (separate future epic, tracked in `AGENTS.md`)
> **Shipped before:** `epics/software-dev-department/` — see below (that
> epic's PRPs 01–02 still need rebasing onto blueprint vocabulary before they
> can run)

---

## Sequencing: this epic blocks `software-dev-department`

Found during a pre-flight audit (2026-08-05); neither epic referenced the
other when written. Both write the **same four files** — `catalog.json`,
`copy.es.json`, `copy.en.json`, and `scripts/validate-autonomy-catalog.mjs`:

| | This epic (PRP 01) | `software-dev` (PRPs 01–02) |
|---|---|---|
| `catalog.json` | renames `skills[]` → `blueprints[]`, `jobs[].skills[]` → scalar `blueprint` | adds an 8th department, **24 jobs, 12 skills** |
| `copy.{es,en}.json` | renames the `skills{}` dict | adds 24 job + 12 skill entries |
| validator | rewrites every `skill`-named rule and counter | must raise its frozen `BUSINESS_EXPECTED` totals |

Running `software-dev` first means authoring 12 skills and 24 jobs into a
schema that is about to be renamed — this epic would then migrate 90 skills
instead of 78, and that fresh content gets rewritten weeks after it lands.
Running this epic first lets `software-dev` author `blueprints[]` natively.
Same total work, minus a migration. **`software-dev` PRPs 01–02 must be
rebased onto blueprint vocabulary after this epic ships.**

---

## Goal

Ship the vocabulary `docs/AGENT-TAXONOMY.md` already decided: the autonomy
catalog's `skills[]` — really 78/41 job titles like "Billing Manager" —
becomes **`blueprints[]`**, each job points at exactly one owning blueprint
instead of an array, and a new explicit `agent_fleet_config.blueprint_ids`
column replaces the fuzzy token-overlap guess (`match-skill-coverage.ts`)
that currently stands in for a real relationship.

This epic changes **naming and linkage only**. It ships no new user-facing
capability an owner couldn't already reach some other way — an agent's
coverage of a catalog entry goes from *guessed* to *declared*, not from
*absent* to *present*. The actual payoff — click an open blueprint, get a
scaffolded agent — is a deliberate follow-on epic (see "Deliberately out of
scope" below).

## Why

Two collisions exist today: "agent" means three different things (the real
fleet, the Kanban roster, and the catalog entries) and "skill" means two (the
daemon's real capability packs in `daemon/skills/`, and the catalog's 78/41
job titles). Both surface in adjacent nav items (`/capabilities` → Skills
next to `/autonomia?view=skills`), and confusing the agent-fleet table with
the Kanban one has already caused one real bug
(`PRPs/completed/11-brain-cron-ingestion-bug.md`). The catalog data itself
settles what these entries actually are: 97% of jobs have exactly one owning
skill, every skill owns at least one job, and all 28 zero-skill jobs are
precisely the ones marked to stay human forever — an org chart wearing the
wrong label. Full rationale, industry comparison, and the rejected
alternatives (Role, Position, Job Title, Persona) are in
`docs/AGENT-TAXONOMY.md`; this epic just builds what that document decided.

## Scope

| Area | What changes | PRP |
|---|---|---|
| Catalog JSON (both catalogs, both locale copy files) | `skills[]` → `blueprints[]`, `jobs[].skills[]` → `jobs[].blueprint` (single-valued), `schema_version` bump, validator updated, the 7 two-skill jobs resolved to one owner each | [01](01-catalog-schema-rename.md) |
| App code | `Skill` type → `Blueprint`, `components/skills/` → `blueprints/`, i18n keys, coverage lib demoted to suggestions | [02](02-app-side-rename.md) |
| Schema + Settings UI | `agent_fleet_config.blueprint_ids text[]`, agents-admin UI to declare it, coverage switches to explicit-link-first | [03](03-fleet-link-and-settings-ui.md) |
| Schema + daemon | Widen `autonomy_job_state.linked_kind` to `tool`/`api`, new `query_blueprints` MCP tool | [04](04-linked-kind-and-daemon-tools.md) |

## Sub-PRP execution plan

1. **[01-catalog-schema-rename.md](01-catalog-schema-rename.md)** ✅ — Catalog +
   copy JSON rename, `schema_version` bump, validator updated, the 7
   two-skill jobs resolved to single owners.
2. **[02-app-side-rename.md](02-app-side-rename.md)** ✅ — Types, components,
   i18n, coverage lib demoted to a suggestion engine. Landed together with 01
   (see 01's status block for why) — real scope ended up wider than the
   written plan (the MAP view, `Job.skill_names`, several more i18n keys);
   see 02's own status block for the full list.
3. **[03-fleet-link-and-settings-ui.md](03-fleet-link-and-settings-ui.md)** ✅ —
   `blueprint_ids` migration + agents-admin UI, coverage switches to
   explicit-link-first. Computed server-side and threaded through the
   existing `capabilities` payload rather than importing the catalog into a
   client bundle; see 03's own status block for the rest of what the written
   plan didn't resolve.
4. **[04-linked-kind-and-daemon-tools.md](04-linked-kind-and-daemon-tools.md)** ✅
   — Widened `linked_kind` to `tool`/`api`; a new daemon `query_blueprints`
   tool; `query_jobs` now returns each job's owning blueprint. `tool`/`api`
   turned out to need a manual-entry UI, not two more enum values slotted
   into the existing picker — neither has a fleet inventory to browse; see
   04's own status block.

01–02 fixed the user-visible word collision and were shippable alone. 03–04
built the foundation the future hiring flow needs (per
`docs/AGENT-TAXONOMY.md` §9) — all four are now live on `main`.

## Deliberately out of scope

- **The hiring flow** — open blueprint → scaffold an agent → review →
  activate, plus reframing `CoverageView` as a hiring report. Its own
  follow-on epic, once "Agent Blueprint" has shipped and settled in real use.
- **Renaming `public.agents`** (the Kanban AI-teammate roster) — a third,
  unrelated "agent" collision, live in 5 files across tasks/search/openclaw
  routes. Separate future epic, tracked in `AGENTS.md`'s "Known alpha gaps"
  so it isn't forgotten.
- **Making the catalog user-editable, and auto-hiring.** Both ruled out
  entirely in `docs/AGENT-TAXONOMY.md` §8, not just deferred.

## Verification & acceptance criteria

- [x] `npm run typecheck` passes
- [x] `npm run build` succeeds, no missing i18n keys
- [x] `npm run i18n:lint` passes
- [x] `npm run validate:autonomy` passes against both catalogs under the new
      schema, including the 6 negative fixtures in
      `scripts/fixtures/autonomy-invalid/`
- [ ] `/autonomia?view=blueprints` renders blueprint names correctly in `es`
      and `en` — code-verified (typecheck/build/data integrity), not a live
      browser render; see the standing gap noted below
- [x] An agent with `blueprint_ids` set shows explicit (not fuzzy-guessed)
      coverage — in `BlueprintCoverageBadge`/`BlueprintDrawer`, not
      `CoverageView` as originally written (that file has no blueprint-
      coverage code at all; see PRP 03's status block). Code-verified via
      `suggestBlueprintCoverage()`'s explicit-link pass; not a live click-
      through
- [x] Existing `autonomy_job_state` rows survive the `schema_version` bump
      untouched — job ids don't change (verified: every job's id is
      byte-identical before/after PRP 01's rename), so board state
      (status/notes/links) carries over
- [x] Existing `agent_fleet_config` rows behave identically with
      `blueprint_ids` NULL (no forced backfill) — guaranteed by the
      migration's structure (`add column` with no default, mirroring
      `agent_fleet_config.mode`'s already-live precedent byte-for-byte);
      not live-verified against a real Supabase project (none reachable
      from this environment — the same standing gap every migration-bearing
      PRP here has flagged)
- [x] `autonomy_job_state.linked_kind` accepts `tool`/`api` (PRP 04) —
      code-verified (constraint SQL, zod schemas on both the app route and
      the daemon tool, `LinkPicker`'s new manual-entry section); the
      migration's own live-apply smoke test needs a real Supabase project,
      unavailable here
- [x] `query_blueprints` returns real catalog + `blueprint_ids` data, not
      fabricated coverage — code-verified end to end (daemon tool → action
      route handler → `agent_fleet_config` join); not exercised from a live
      agent chat turn
- [ ] Browser click-through (both themes, both locales, mobile width) —
      flagged as a standing gap across every autonomy epic to date; this
      environment has never been able to exercise it either
