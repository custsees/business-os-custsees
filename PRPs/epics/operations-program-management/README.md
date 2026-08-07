# EPIC: Operations — Program Management (`program-manager` blueprint)

> **Status:** Implemented 2026-08-07 (PRP 01, single-PR). Written 2026-08-06
> from the owner's ask: PM work (kickoff packs, status updates, scope calls,
> handoffs, SOPs, final-ship approval) is scattered across other blueprints
> with no dedicated owner. Shipped exactly as scoped: one blueprint
> (`program-manager`), 5 new `Steering`-group jobs (1 autonomous +
> 4 assisted), full bilingual copy, validator counts raised
> (193→198 jobs, 90→91 blueprints, operations 23→28) — pure catalog content,
> zero component/route/migration changes, matching the consumer audit below.
> `npm run validate:autonomy` (`AUTONOMY_REQUIRE_FULL_COVERAGE=1`) reports
> 100% bilingual coverage on both catalogs. Not verified live: the browser
> click-through (`/autonomia?dept=operations` Steering column,
> `?view=blueprints` drawer, `?view=map` fan slice) — no browser in this
> environment, the same standing gap every autonomy epic here has flagged.
> **Locked before writing this doc:** new blueprint inside the existing
> `operations` department, **not** a 9th department — departments are
> outcome-owning containers; PM is cross-cutting, and a department also
> carries color + bilingual copy + layout weight across `MapView`/`FanView`/
> `SkyView`/`Spokes`/`DepartmentTabs` that a blueprint doesn't. Not re-opened;
> nothing found below contradicts it.
> **Prerequisites:** `agent-blueprint-taxonomy` (blueprint vocabulary),
> `agent-blueprint-hiring-flow` (self-service hire path), `software-dev-department`
> (closest precedent — read its README first, referenced throughout below).

---

## Goal

Give the operations department a `program-manager` blueprint that owns
cross-workstream planning work — milestone tracking, dependency mapping, risk
tracking, sprint planning, capacity allocation — none of which any existing
operations blueprint owns today. Ship as a pure catalog content change: one
new blueprint id, five new staged jobs in a new `Steering` group, full
bilingual copy, and the validator's frozen counts raised to match. No new
department, no code changes, no fleet-agent seed migration.

## Why this is smaller than `software-dev-department` (verified, not assumed)

That epic's real cost was the *department* — a new CSS color token, new i18n
department label, a since-obsoleted radial-engine rewrite proposal, and (after
a second revision pass) a 3-agent fleet seed migration. This epic touches an
**existing** department, so all of that is off the table by construction. A
full consumer audit (component-by-component, not assumed) found:

- `job.group` is a free-text display label with zero hardcoded whitelist —
  used in `FanView.tsx` (fan-slice grouping, dynamically sized by job count),
  `JobNodeMap.tsx` (badge text), `DepartmentHub.tsx` (hover title),
  `BlueprintDrawer.tsx` (subtitle), `BoardView.tsx` (search matching),
  `suggest-links.ts` (tokenization). A new `Steering` group needs **zero**
  code changes anywhere — it renders the moment the catalog data exists.
- `DepartmentTabs.tsx` and `Headline.tsx` compute everything from
  `catalog.getDepartments()`/`getJobsByDepartment()` — no hardcoded per-department
  job counts.
- `BlueprintsView.tsx`, `BlueprintCoverageBadge.tsx`, and the hiring flow
  (`unknownBlueprints()` in `src/lib/agent-fleet-validation.ts`) all resolve
  against `catalog.getBlueprints()` dynamically. A new blueprint id in
  `catalog.json` is immediately browsable, drawer-able, and hireable with no
  registration step anywhere else.
- **`CoverageView.tsx` re-confirmed (4th time across this epic family) to
  contain zero blueprint-coverage code** — it's job-status progress
  (`useAutonomyState`), unrelated to blueprint staffing. Docs that still cite
  it for blueprint coverage remain wrong; not re-fixed here, out of scope.
- `verify-catalog-seam.mjs` is **not** a recurring gate — it's a one-time
  regression check pinned to the `autonomy-family-mode` refactor's `git show
  <ref>` baseline, already run and closed. It is not in `.github/workflows/ci.yml`
  and has no bearing on this epic. CI-enforced gates are exactly: `typecheck`,
  `test` (vitest), `i18n:lint`, `validate:autonomy` (with
  `AUTONOMY_REQUIRE_FULL_COVERAGE=1`, both `business` and `family` catalogs),
  `build`.
- `src/features/autonomy/data/index.test.ts` (added by `software-dev-department`)
  is generic across both catalog modes and asserts no hardcoded counts — it
  needs **no edits**, it just needs the new content to satisfy its three
  invariants (blueprint resolves, department has jobs in both locales,
  always_on↔blueprint-null / staged↔blueprint-non-null).

## Verified ground truth

Re-verified against the real files, not the ask's draft — three things in the
original ask turned out to be wrong or need correcting:

1. **`operations--scope-trade-off-calls` does NOT have `blueprint: null` as an
   oversight** — it's `presentation: always_on`, and the validator's
   `always-on-nonempty-blueprint` rule *requires* `blueprint: null` for every
   always_on job. Same for `software-dev--product-roadmap-bets`
   (`always_on`, archetype `Strategy`). **Neither job can take a blueprint at
   all**, regardless of design preference — this is a hard schema fact, not a
   judgment call.
2. **Operations' groups are not 9 interchangeable buckets** — 4 of the 9
   (`Judgment`, `Relationships`, `Strategy`, `Quality`) are archetype-named
   groups that each hold exactly the department's one always_on job of that
   archetype. This pattern holds in 29 of 30 instances across the whole
   catalog (7 departments × archetypes actually used); the one exception is
   `software-dev :: Quality`, which mixes 7 staged jobs into its always-on
   job's group. Only 5 of operations' 9 groups (`Onboarding`, `Build Ops`,
   `Reliability`, `Client Comms`, `Knowledge`) currently hold staged work.
   `alwaysOnPerDepartment: 4` is a **single shared constant** applied to every
   department in the validator's loop (`scripts/validate-autonomy-catalog.mjs:251`)
   — operations cannot gain a 5th always_on job without restructuring that
   constant into a per-department map, a materially bigger and riskier change
   than adding staged jobs. **`risk-register`/`capacity-allocation` cannot be
   `always_on`/archetype `Judgment` as originally sketched — they have to be
   staged jobs, like the other three candidates.**
3. **AGENTS.md was already corrected** (by `board-teammates-rename`'s
   follow-up pass and the taxonomy epic before it) — `agent_fleet_config` is
   the fleet's source of truth, `daemon/agents.json` a legacy fallback that
   doesn't exist in this repo at all (confirmed: `daemon/agents.json` →
   file not found). No agent-fleet content in this repo currently seeds an
   operations persona of any kind — the only `agent_fleet_config` seed
   migration in `supabase/migrations/` is `20260806010000_software_dev_agent_fleet_seed.sql`.
   Whatever operations-facing agent(s) a real installation runs today (e.g.
   this repo's own daemon's `crons.json` references an `operator` agentId)
   live entirely in that installation's live Supabase table and/or per-install
   config, not in this repo.

Everything else in the ask's draft checked out:

- Catalog shape confirmed: `src/features/autonomy/data/catalog.json`
  (`schema_version: "1.1"`), `blueprints` is a flat array of 90 id strings,
  `jobs[]` shape is exactly `{id, department, group, icon, autonomy, wave,
  stage, presentation, archetype, blueprint, tools}` (prose lives in
  `copy.*.json`, joined by `job.id`/`blueprint.id`).
- `stage` is **not** free text — it's one of exactly 4 values
  (`Foundation`/`Capture`/`Generate`/`Orchestrate`), fixed 1:1 with
  `wave` 1-4 identically across every department (verified: zero
  department/wave combination uses a different label). New jobs just need
  `wave: N` and the matching fixed `stage` string, no new stage design.
  `catalog.stages` itself only stores `{wave}`; the name/sub display text
  lives once, globally, in `copy.*.json`'s `stages` object — nothing to add
  there either.
- Family mode (`catalog.family.json` + `copy.family.*.json`, behind
  `buildCatalog(mode)`) has 7 departments (`home/money/food/health/care/time/records`)
  — no `operations`. **This epic is business-catalog-only**, confirmed.
- A blueprint's "department" (`getBlueprintDepartment()`,
  `src/features/autonomy/data/index.ts:291`) is derived at read time from the
  first job referencing it — not a stored field. A blueprint referenced by
  zero jobs resolves to `undefined` department. 3 of the 90 existing
  blueprints (`help-content-writer`, `personal-brand-designer`,
  `tiktok-content-analyst`) are already orphaned this way — not unprecedented,
  but not something to add to deliberately (see Decision 1 below).
- Blueprints can legitimately be shared across departments — confirmed by
  `index.test.ts`'s own comment (`meeting-intelligence-engineer` owned by
  both `deals--call-capture` and `operations--transcript-processing`). Not
  used by this epic (own-new-only, see below), but confirms sharing isn't
  itself the problem with reassignment — orphaning + live-coverage risk is.
- Icon registry: `AlertTriangle`, `CalendarClock`, `Waypoints`, `Gauge`,
  `ListChecks` are all already imported in `src/features/autonomy/lib/icon-registry.ts`
  and mirrored in the validator's duplicated `ICON_REGISTRY_KEYS` set — no new
  icon import needed for any of the 5 proposed jobs.
- Every one of the 90 existing blueprints has a **non-empty** `requires`
  field (checked programmatically — 0 blank) — even blueprints needing no
  integration say so explicitly (e.g. `company-knowledge-base`: `"No API
  keys"`). `program-manager`'s copy must follow this convention, not leave it
  blank.

## Locked decisions (confirmed with the owner 2026-08-06)

1. **Own new jobs only — `program-manager` does not take over any existing
   job's `blueprint` field.** Two of the eight originally-cited jobs
   (`scope-trade-off-calls`, `product-roadmap-bets`) can't be reassigned at
   all (fact #1 above). Reassigning any of the other six (e.g.
   `status-updates` → orphaning `delivery-status-reporter`, its only
   referencing job) risks silently breaking a live installation's
   `agent_fleet_config.blueprint_ids` coverage for zero catalog benefit — five
   new jobs are enough to make the blueprint meaningful without touching
   anything that already works.
2. **All 5 new jobs land in a new `Steering` group**, not split into the
   existing `Judgment` group. Matches the near-universal convention (fact #2)
   instead of adding a second mixed-group exception. `Steering` becomes
   operations' 6th group carrying staged work.
3. **Catalog-only — no `agent_fleet_config` seed migration.** No department
   besides software-dev's one-time bootstrap has ever had one; 78 of the
   catalog's 90 blueprints have zero seeded agents today, and owners staff
   them via Settings or the existing "Hire" button
   (`agent-blueprint-hiring-flow` epic) once a blueprint exists to hire. The
   `program-manager` blueprint will read `'unfulfilled'` (displayed as
   "open") in the hiring report until the owner does one of those — exactly
   the self-service path that epic was built for. Unlike software-dev, this
   isn't blocked on missing tooling — `program-manager`'s job set maps
   cleanly onto tools that already exist (task/project tools, the autonomy
   actions) — it's simply not this epic's place to pre-empt the owner's own
   fleet decision.
4. **One PRP.** The entire blast radius is `catalog.json` +
   `copy.es.json` + `copy.en.json` + the validator's frozen `BUSINESS_EXPECTED`
   block in `scripts/validate-autonomy-catalog.mjs` — one atomic content
   change. There's no scaffold/content seam to split on (no department to
   stand up first), and splitting counts from the jobs that require them
   would just mean PRP 1 leaves CI red until PRP 2 lands.

## Proposed job set (structure locked by the decisions above; exact
wave/autonomy split is this PRP's content call, given here as a concrete
starting point — not re-litigated field by field before implementation)

| id | group | wave | stage | autonomy | icon |
|---|---|---|---|---|---|
| `operations--milestone-tracking` | Steering | 2 | Capture | autonomous | `CalendarClock` |
| `operations--dependency-mapping` | Steering | 2 | Capture | assisted | `Waypoints` |
| `operations--risk-register` | Steering | 3 | Generate | assisted | `AlertTriangle` |
| `operations--sprint-planning` | Steering | 3 | Generate | assisted | `ListChecks` |
| `operations--capacity-allocation` | Steering | 4 | Orchestrate | assisted | `Gauge` |

All five: `department: "operations"`, `presentation: "staged"`,
`archetype: null`, `blueprint: "program-manager"`, `tools: []` (no
third-party integration — same as most existing operations jobs;
`meeting-follow-ups`/`integration-builds`/`data-migration`/`monitoring-alerting`
are the exceptions, not the norm). `capacity-allocation` deliberately caps at
`assisted`, never `autonomous` — same rung as `handoff-docs`/`sop-generation`
for the same reason: the final call has a real cost either way, but unlike
`scope-trade-off-calls` (which stays human forever), a person here is working
*from* a data-backed draft, not from scratch — that's exactly what the
`assisted` rung means in this catalog, not `always_on`.

Placement rationale: `milestone-tracking`/`dependency-mapping` are
Wave-2/`Capture` — structured rollup work, same wave as
`cost-usage-tracking`/`document-extraction`. `risk-register`/`sprint-planning`
are Wave-3/`Generate`, same wave as `status-updates`/`handoff-docs`.
`capacity-allocation` is Wave-4/`Orchestrate`, the most judgment-heavy of the
five, same wave as `monitoring-alerting`/`incident-response`.

## Validator counts this PRP must raise (computed, not estimated)

`scripts/validate-autonomy-catalog.mjs`'s `BUSINESS_EXPECTED`:

| Key | Today | After |
|---|---|---|
| `jobs` | 193 | **198** (+5 staged) |
| `blueprints` | 90 | **91** (+1) |
| `byAutonomy.autonomous` | 107 | **108** (+1: `milestone-tracking`) |
| `byAutonomy.assisted` | 45 | **49** (+4) |
| `byAutonomy.manual` | 41 | 41 (unchanged) |
| `byPresentation.staged` | 161 | **166** (+5) |
| `byPresentation.always_on` | 32 | 32 (unchanged) |
| `byDepartment.operations` | 23 | **28** (+5) |
| `alwaysOnPerDepartment` | 4 | 4 (unchanged — operations still has exactly 4) |
| `deptAutonomy.operations.autonomous` | 11 | **12** |
| `deptAutonomy.operations.assisted` | 7 | **11** |
| `deptAutonomy.operations.manual` | 5 | 5 (unchanged) |

`departments` (8), every other department's `byDepartment`/`deptAutonomy`,
and `FAMILY_EXPECTED` are all unchanged. Sanity check: 108+49+41=198=166+32,
and 12+11+5=28. If the content PRP's final authored split differs from the
table above, these numbers must be recomputed from the real data (the way
`software-dev-department`'s PRP 02 did — via the validator's own coverage
output — see its status block), not hand-adjusted.

## Sequencing

Single PRP, no dependencies beyond what's already shipped:

1. **[01-program-manager-blueprint-and-jobs.md](01-program-manager-blueprint-and-jobs.md)**
   — the blueprint, the 5 jobs, full bilingual copy, the validator table
   above, and verification.

## Verification & acceptance criteria (whole epic)

- [ ] `npm run typecheck` / `npm run test` / `npm run i18n:lint` /
      `npm run build` all pass
- [ ] `npm run validate:autonomy` (with `AUTONOMY_REQUIRE_FULL_COVERAGE=1`,
      matching CI) passes for both `business` and `family` catalogs — 100%
      bilingual coverage on the 5 new jobs + 1 new blueprint, all invariants,
      all 6 negative fixtures
- [ ] `src/features/autonomy/data/index.test.ts` passes unmodified against
      the new content
- [ ] `program-manager` renders in `/autonomia?dept=operations`'s board (new
      `Steering` group/column) and in `/autonomia?view=blueprints` with
      status "open" (unfulfilled, no fleet coverage) — no browser in this
      environment to verify live, same standing gap every autonomy epic here
      has flagged; code-verified via the consumer audit above instead
- [ ] `query_jobs`/`query_blueprints` (daemon MCP tools) filter cleanly by
      `department: "operations"` and return the 5 new jobs / the new
      blueprint — same generic `department` param every prior department
      addition already exercised, not re-verified live
