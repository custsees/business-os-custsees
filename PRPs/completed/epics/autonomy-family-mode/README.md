# Epic: Autonomy Family Mode — the household half of the board

> **Status: ✅ COMPLETE (2026-08-04).** Written from the owner's ask: make
> `installation_modules.autonomy.mode = 'family'` a real, complete mode —
> board, radial map, coverage and skills — instead of the `ReservedModeNotice`
> placeholder it rendered before this epic. Flipping the switch in
> **Settings → Módulos** now reshapes the surface *and* the fleet, front end
> and back end.
>
> All 7 PRPs shipped, each with its own filled-in status block naming what
> was verified and what wasn't (below and in each PRP file). Two real defects
> were found and fixed beyond what any single PRP's original design called
> for: a `useAutonomyState` staleness bug on an in-place mode change (PRP 05),
> and a `POST /agents/reload` handler that refreshed the agent registry but
> never resynced the cron scheduler against the new mode (PRP 06). `AGENTS.md`'s
> stale fleet-source-of-truth claim, found during Phase 0 discovery (§0.5),
> is corrected (PRP 07).
>
> **Honest gap list** (none of these were verifiable without the owner, in
> this environment): the full browser click-through in either mode (both
> themes, both locales, mobile width — no browser available here); a genuine
> second `member`-role session against the family board; the Tauri desktop
> build for these surfaces; a live Supabase round-trip of the new `catalog`
> column and the fleet mode filter (no Supabase project connected in this
> environment); and `docker compose up` on a clean VPS exercising PRP 06's
> daemon boot changes (a pre-existing gap, unchanged by this epic).

Before this epic, `/autonomia` in family mode rendered a lock icon and the
sentence "el modo Familia aún no está construido." Everything behind it —
7 departments, 165 jobs, 78 skills, a polar wheel, a coverage view, a skills
catalog — existed only for a business. This epic built the household half:
**7 family departments × 84 jobs × 41 skills**, on the same board, the same
map, the same evidence rule, plus the fleet plumbing that makes a mode flip
mean something on the daemon side too.

The reason this is worth building is not symmetry. It's that **family mode is
the mode this installation can actually deliver.** The business catalog is
almost entirely aspirational — 165 jobs, nearly all `not_started`, describing a
company that doesn't exist here. The household catalog maps onto capabilities
that are already running: the finances module ingesting real statements, the
calendar pen, the `events-scout` agent, the Artificial Brain, Todoist sync. The
board will show **evidenced `live` jobs on day one**, which is the entire point
of the evidence rule (`docs/AUTONOMY-MAP.md` §"Status, notes and the evidence
rule"). Family mode is where this board stops being a wish list.

---

## Phase 0 — Discovery (completed 2026-08-04)

### 0.1 The blocking defect: the catalog is a compile-time singleton

`src/features/autonomy/data/index.ts` opens with a static
`import catalogJson from './catalog.json'` at module scope. All 12 accessors
(`getDepartments`, `getJobs`, `getSkills`, `getJob`, `getSkill`, `getCounts`,
`getJobsByDepartment`, `getJobsBySkill`, `getSkillDepartment`, `getStages`, …)
are pure functions closed over that one frozen object.

**No accessor takes a mode parameter. There is no seam anywhere.**

Measured blast radius: **43 files import from the data layer** across 4
views, 8 libs, 2 API routes — but that grep counted type-only imports
(`import type { Job }`) alongside real accessor calls. PRP 01's
implementation found the real number smaller: **19 accessor call sites
across 16 files** (see that PRP's status block). The type-only importers
needed no migration at all.

Two consequences that make family mode impossible today, not merely empty:

- `src/app/api/autonomy/state/route.ts:134` validates every write with
  `getJob(jobId)` against the singleton. In family mode **every PATCH would
  400** — family job ids aren't in the business catalog. The board would render
  (once content existed) and then refuse every status change.
- `src/app/api/openclaw/action/route.ts:601` calls `getJobs('es', filter)` —
  hardcoded singleton *and* hardcoded locale. The locale hardcode is a
  **pre-existing bug** independent of this epic: an `en` installation gets
  Spanish job names back from `query_jobs`. Fixed in PRP 01 as adjacent work.

### 0.2 Where the business shape is hardcoded

| What | Where | Effect under a family catalog |
|---|---|---|
| 7 department ids → CSS vars | `lib/department-color.ts:5-13` | Every family department resolves to `var(--muted)` — **the whole board goes grey** |
| `--dept-*` tokens (7) | `globals.css:144-150` | Same |
| `N = 7`, `360 / 7` | `map/Spokes.tsx:9-10`, `map/DepartmentHub.tsx:17`, `map/useMapEngine.ts:5` | Wheel geometry breaks if the count differs; `(focusedIdx + d + 7) % 7` at `useMapEngine.ts:165` indexes past the end |
| Fallback `?? 'sales'` | `board/BoardView.tsx:26` | Empty board on first load |
| "Company Knowledge Base" | `autonomy.map.knowledgeBaseLabel` | Business copy in a mode-shared namespace |
| Lucide icon allowlist | `lib/icon-registry.ts` | Family icons (`Home`, `Utensils`, `Baby`, `Dog`, `HeartPulse`, `GraduationCap`…) silently fall back to `Circle` |
| `WAVES = [1,2,3,4]` | `lib/board-model.ts:35` | Fine — family keeps 4 waves (D5) |

**Decision:** the map's hardcoded `7` is fixed in PRP 02 even though family also
ships 7 departments (D4). It is a latent bug either way, PRP 02 is already in
that code, and leaving it would mean the next catalog silently breaks the wheel.

### 0.3 Tooling is hostile to a second catalog

`scripts/validate-autonomy-catalog.mjs` hardcodes
`EXPECTED = { departments: 7, jobs: 165, skills: 78, … }` plus per-department
autonomy splits, and reads one fixed path pair. It also runs a **provenance
check** (`checkProvenance`) against `docs/skilltree-reference/` — proving the
business prose was rewritten rather than lightly edited from the SkillTree
source.

A family catalog has **no such source**, so that pass must be skipped for
family — correctly, not as a loophole: family content is original by
construction, there is nothing it could have been copied from.

Invariants a family catalog must still satisfy (these are structural, not
business-specific, and PRP 03 inherits all of them):

1. Unique job ids.
2. `wave === null` ⟺ `presentation === 'always_on'` ⟺ `stage === null`.
3. `always_on` jobs: `autonomy: 'manual'`, non-null `archetype`, **empty**
   `skills[]`, and empty `replaces` / `ladder` / `how_to_run` in copy.
4. Every `skills[]` entry resolves to a declared skill id.
5. No orphan copy entries (prose for a job that no longer exists).

### 0.4 Persistence survives a flip — by accident, not by design

`supabase/migrations/20260801000000_autonomy_map.sql` declares
`job_id text primary key` with **no mode or catalog column**.

The good news: reads left-join *from* the catalog, so the inactive mode's rows
are simply invisible, and **flipping back preserves business progress**. The
bad news: that is a side effect of an id-naming convention, not a guarantee.
And `GET /api/autonomy/state` returns **all rows unfiltered**, so the inactive
mode's state ships to the client on every board load.

**Decision (D6):** add an explicit `catalog` column. Turns an accident into a
contract, lets the GET filter, and costs one idempotent migration.

### 0.5 The fleet is already database-driven — `AGENTS.md` is stale

This is the discovery that reshaped the epic, and it contradicts the repo's own
documentation.

`AGENTS.md` describes `daemon/agents.json` as the fleet's source of truth and
warns it is git-ignored per-installation. **That has not been true since
PRP 13.** The actual chain, in `daemon/src/agent/registry.ts:80-125`:

```
remote fleet (Supabase, via GET /api/openclaw/agents-config)
  └→ local cache (daemon/data/…)
       └→ daemon/agents.json          ← LEGACY fallback only
            └→ single default agent (env)
```

Agents live in the **`agent_fleet_config` table** (`is_active` flag), served by
`src/app/api/openclaw/agents-config/route.ts`, and the daemon **already
hot-reloads**: periodically (`AGENTS_CONFIG_REFRESH_MS`, 300 s default) and on
a `POST /agents/reload` triggered after any successful mutation in the app.

So "flip the mode, the fleet follows" runs on plumbing that already exists.
The swap decomposes into three layers with very different costs:

| Layer | Storage | Swap cost |
|---|---|---|
| **Agents** | `agent_fleet_config` table, hot-reload | **Low** — toggle activation by mode, `POST /agents/reload` |
| **Crons** | `daemon/crons.json` on disk, daemon-owned, mutated through the scheduler API (`daemon/src/scheduler/config.ts:40`) | **Medium** — enable/disable via that API. The file is also hand-editable, and `scheduler/state.ts:13` deliberately keeps pause/history *outside* it so redeploys don't reset them |
| **Skills** | `daemon/skills/<name>/SKILL.md` on disk, referenced by id from each agent's `skills[]` | **Zero** — both sets ship on disk; which load follows from which agents are active |

`AGENTS.md`'s stale claim is corrected in PRP 07 regardless of the rest.

### 0.6 The current fleet is already family-flavoured — and must carry over

Inventory as it stands: **3 agents, 5 crons, 4 skills.**

| Kind | Id | Reads as |
|---|---|---|
| agent | `operator` | mode-neutral |
| agent | `assistant` (skill: `finance-analyst`) | household |
| agent | `events-scout` (skill: `local-events-scout`) | household |
| cron | `daily-briefing`, `telegram-daily-briefing` | mode-neutral |
| cron | `local-events-daily`, `finance-ingest`, `finance-monthly-memory` | household |
| skill | `finance-analyst`, `local-events-scout`, `statement-ingestion` | household |
| skill | `autonomy-map` | mode-neutral |

**This constrains PRP 06 hard, and it is the epic's easiest thing to get
wrong.** These artifacts run *today*, under `mode = 'business'` (the default).
If the fleet-mode migration tagged them `family`, flipping to business would
**deactivate a working installation's entire fleet** — the daemon would fall
through to a single default agent and the crons would stop.

**Decision (D7):** `agent_fleet_config.mode` is **nullable**, and `NULL` means
*runs in every mode*. The migration backfills **every existing row to `NULL`**.
Nothing that runs today changes behaviour in either mode. Only artifacts
authored *after* this epic may carry a non-null mode, and only where a real
mode-specific reason exists. This matches the repo's "absent row means enabled
with defaults" idiom (`src/lib/modules.ts`, `autonomy_job_state`) rather than
inventing a new one.

Consequence worth stating: because the existing fleet is household-shaped and
now explicitly carries into family mode, **coverage lights up immediately** —
`finance-analyst`, `local-events-scout` and `statement-ingestion` map onto real
family jobs in Money, Time & Logistics and Records. That is the payoff described
at the top of this README, and PRP 06 is where it lands.

### 0.7 Two mode axes can disagree

`installation_modules` carries an independent `mode` for **finances**
(`family` | `business`) and for **autonomy**. An installation can legitimately
sit at `finances = business, autonomy = family`.

**Decision (D8):** leave them independent. They answer different questions —
"how is money modelled here" vs. "what does this org's automation ladder look
like". A single installation-level persona would be a larger, separate
decision, and collapsing them now would silently re-denominate a working
finances install. PRP 05 documents the interaction; it does not couple them.

---

## Decisions taken

| # | Decision | Rationale |
|---|---|---|
| D1 | Mode scope = **board + fleet** | Owner's call. §0.5 shows the plumbing already exists, so the wide reading is affordable |
| D2 | Catalog depth = **~84 jobs, ~40 skills** | Right-sized. Parity (165) is ~2,600 bilingual prose fields and invites padding |
| D3 | Seam = **`buildCatalog(mode)` factory + `CatalogProvider`** | Accessor *names* stay identical, so 43 call sites change mechanically. Both catalogs are static JSON — memoize both, cost nothing |
| D4 | Family ships **7 departments** | Preserves the map's heptagram geometry; matches capabilities this install already runs. The hardcoded `7` is still fixed (§0.2) |
| D5 | Family keeps **4 waves, 3 autonomy levels, 5 archetypes** | Same ladder semantics; the board/map/coverage need no structural change |
| D6 | `autonomy_job_state` gains a **`catalog` column** | §0.4 — makes flip-safety a contract |
| D7 | `agent_fleet_config.mode` **nullable, `NULL` = all modes**, existing rows backfilled `NULL` | §0.6 — the current fleet must keep running in both modes |
| D8 | Finances mode and autonomy mode stay **independent** | §0.7 |
| D9 | Provenance check **skipped for family** | §0.3 — no source to have copied from |
| D10 | Family board will be **sparser than business** and that ships as-is | 8 staged jobs over 12 (autonomy × wave) cells vs. business's ~19.6. A household genuinely has fewer distinct processes than a company. Padding to fill cells would be dishonest content |

## The family catalog (D2, D4)

Seven departments, each mapping to a capability this installation already has
or plausibly could:

| id | es | en | Covers | Existing capability |
|---|---|---|---|---|
| `home` | Hogar | Home | maintenance, repairs, supplies, seasonal | — |
| `money` | Dinero | Money | budget, bills, statements, taxes | **finances module, `finance-analyst`, `statement-ingestion`** |
| `food` | Comida | Food | meal planning, groceries, nutrition | — |
| `health` | Salud | Health | appointments, meds, insurance, records | — |
| `care` | Familia | People & Care | school, activities, elders, pets | — |
| `time` | Agenda | Time & Logistics | calendar, travel, events | **calendar pen, `events-scout`** |
| `records` | Vida Digital | Records & Digital | documents, subscriptions, devices | **Artificial Brain, Todoist** |

Target shape: **7 × 12 = 84 jobs** (4 `always_on` + 8 `staged` per department),
**~40 skills**, 4 waves, 5 archetypes. Exact per-department autonomy splits are
authored in PRP 03 and frozen into the validator's family `EXPECTED` block.

Family archetypes (the "human edge" — why a job stays human), replacing
business's Strategy / Relationships / Quality / Judgment / Taste:

- **Care** — attention that cannot be delegated
- **Judgment** — decisions that turn on this household's circumstances
- **Memory** — the family's own history and context
- **Values** — what this household chooses to stand for
- **Presence** — being physically, actually there

---

## PRPs

| # | PRP | Deliverable | Depends on |
|---|---|---|---|
| 01 | [Catalog seam](01-catalog-seam.md) ✅ | `buildCatalog(mode)` + `CatalogProvider`; mode-aware API routes. **Pure refactor, verified byte-for-byte equivalent** — 19 real call sites across 16 files, not 43 (see the PRP's status block) | — |
| 02 | [Deshardcode the shape](02-deshardcode-shape.md) ✅ | Dynamic dept colours (CSS `var()` fallback, simpler than the sketched design), `N`/wheel math from catalog, icon registry, drop `'sales'` fallback | 01 |
| 03 | [Family catalog structure](03-family-catalog-structure.md) ✅ | `catalog.family.json` (7 depts, 84 jobs, 41 skills); validator parameterized per catalog, new `unresolved-icon` rule | 01, 02 |
| 04 | [Family content, es + en](04-family-content.md) ✅ | 84/84 jobs + 41/41 skills authored, both locales, 0 placeholders; coverage gate now wired into CI | 03 |
| 05 | [Persistence + flip semantics](05-persistence-and-flip.md) ✅ | `catalog` column, scoped GET, `router.refresh()` on flip, one real useEffect staleness bug found + fixed | 01 |
| 06 | [Fleet mode](06-fleet-mode.md) ✅ | `mode` column (nullable) on agents + crons, mode-scoped activation, **existing fleet carried into family**, found + fixed a scheduler resync gap the original design missed | 01, 05 |
| 07 | [Docs + cleanup](07-docs-and-cleanup.md) ✅ | `ReservedModeNotice` deleted, `AUTONOMY-MAP.md` rewritten for both catalogs, **`AGENTS.md`'s stale fleet claim fixed**, epic moved to `completed/epics/` | all |

Strict order for 01 → 02 → 03 → 04. PRPs 05 and 06 run in parallel after 01.

## Deliberate non-goals

- **No shared rail-shell extraction.** `AutonomyShell` still copies
  `DeckShell` / `FinancesShell`. Same reasoning as the autonomy-map epic: this
  epic must not touch two already-shipped surfaces.
- **No user-authored catalogs.** Both catalogs stay curated repo content
  (`docs/AUTONOMY-MAP.md` §"What this is not"). A UI for defining departments
  and jobs is a different product.
- **No third mode.** `AUTONOMY_MODES` stays `['business', 'family']`.
- **No unification of `match-skill-coverage.ts` and `suggest-links.ts`.**
  Flagged as reasonable future cleanup in `docs/AUTONOMY-MAP.md`; still not
  this epic's job.
- **No `?dept=` deep-link on the MAP view.** Still open from the hardening
  epic, still out of scope here.

## Testing gap

Unchanged from the autonomy-map epic: the app half of this repo has **no test
runner**. "Done" means `npm run typecheck` + `npm run build` +
`npm run i18n:lint` + `npm run validate:autonomy` (both catalogs) + manual QA.

PRP 01 is the one place that deserves more than that — it is a 43-call-site
refactor whose entire acceptance criterion is *nothing changed*. It ships with
a standalone node script that diffs every accessor's output between the
pre-refactor singleton and `buildCatalog('business')`, field by field, and
fails on any difference.
