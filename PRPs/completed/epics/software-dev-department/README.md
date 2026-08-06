# EPIC: Software Development Department (`software-dev`)

> **Status:** ✅ Done (2026-08-06) — all 3 PRPs shipped, PRs #56-#57
> **Target Release:** Business OS v2.4
> **Prerequisites:** Autonomy Map Epic (`PRPs/completed/epics/autonomy-map/`), Multi-Agent Epic (`PRPs/completed/epics/multi-agent/`), Capabilities Hub (`PRPs/completed/25-capabilities-hub.md`), `PRPs/completed/epics/agent-blueprint-taxonomy/` (shipped 2026-08-05, rebase now done)

---

## ⚠️ Second revision pass (2026-08-06) — MCP tooling doesn't exist, scope cut to match

Beyond the pre-flight audit below (which was already done when this pass
started), a second ground-truth check found the epic's core premise for
PRP 03/04 doesn't hold: **this daemon registers exactly one MCP server**
(`mcpServers: { 'business-os': businessOsServer }`, `daemon/src/agent/
engine.ts`). There is no GitHub, Cloud Run, or Firebase MCP integration
anywhere in this codebase — not a missing config value, a whole unbuilt
subsystem (credentials, per-installation wiring, the server registration
itself). PRP 03's "MCP Tool Binding" section and PRP 04's finance/brain/
slash-command integrations were written against tools and API fields
(`create_task`'s nonexistent `department` param, arbitrary brain
`MEMORY_TYPES`, a `/dev` slash-command router) that don't exist either.

Put to the owner directly: **catalog-only department**, matching how every
other department in this product already works — three
`agent_fleet_config` personas scoped to the real, existing tool allowlist
(`DAEMON_ALLOWLIST_IDS` — task/project management, calendar, finance,
notify, delegate, `search_history`/`store_memory`, the autonomy actions,
plus the SDK builtins `WebSearch`/`WebFetch`/`Read`/`TodoWrite`) and real
`daemon/skills/` prompt packs, not literal code-writing/PR/deploy tools.
Confirmed and chosen over "build the MCP infra first" (a separate,
much larger, unplanned epic) and "skip agents for now" (ship the catalog
only). This is why the catalog's own always-on jobs and staged-job ladders
never claim an agent runs tests or opens a PR — every "autonomous" rung
here means the *business process* graduated to no manual step, achieved
through the same tools every other department already has (log a task,
store a memory, search history), not through a code-execution tool that
doesn't exist.

**Consequence for PRP 04**: its entire scope collapses to *verification*,
not new code. `BuildJobButton.tsx` already files "build this job" work
under a real board project generically, for any department, with zero
per-department wiring — confirmed by reading the component, not assumed.
Command Deck's fleet view and `/chat`'s agent picker both list whatever
`agent_fleet_config` rows exist, also generically. Adding 3 new agent rows
in PRP 03 is sufficient for all of "Board & Projects" and "Command Deck"
integration from the original PRP 04 — no separate PRP needed. The
Brain/Finance/slash-command sections are declined outright as unplanned,
unrelated feature work (see PRP 04's own status block for the full
per-claim audit) — PRP 04 as a file is being retired into a verification
note inside PRP 03 rather than shipping as its own PR.

## ⚠️ Pre-flight audit findings (2026-08-05)

These PRPs were authored at `85c02bd`, **before** the `autonomy-family-mode`
epic merged (`b6f0580`), and describe a codebase that has since moved. An
audit against the real files found four issues. Each is annotated in place in
the PRP it affects; summarized here so nobody starts without seeing them.

| # | Issue | Where | Severity |
|---|---|---|---|
| 1 | **The dynamic N-department radial engine is already built** — `autonomy-family-mode` PRP 02 replaced the hardcoded 7. PRP 01 §3 proposes re-deriving it under different variable names; applying it would be a pure rename with regression risk. | PRP 01 §3 | Obsolete — do not implement |
| 2 | **The 4 always-on jobs invert the meaning of `always_on`.** In this catalog it means "stays human forever," not "runs continuously" — all 28 always-on jobs in each existing catalog are `manual` with empty `skills[]`. Cron-driven sentinels violate 2 of the validator's 3 always-on rules. | PRP 02 | Redesign required |
| 3 | **The validator is never mentioned in any of the 4 PRPs**, but `BUSINESS_EXPECTED` freezes `departments/jobs/skills/byDepartment/byAutonomy/byPresentation/deptAutonomy`, and CI runs it with `AUTONOMY_REQUIRE_FULL_COVERAGE=1`. Adding this department fails all of it. | PRPs 01, 02 | Blocker |
| 4 | **`daemon/agents.json` is not the fleet** — it's a legacy fallback since the completed PRP 13; the source of truth is the `agent_fleet_config` Supabase table. Agents committed to the JSON file would live somewhere a healthy installation never reads. | PRP 03 | Wrong architecture |

## Sequencing: `agent-blueprint-taxonomy` shipped first (2026-08-05)

That epic renamed the catalog's `skills[]` → `blueprints[]` and
`jobs[].skills[]` → a scalar `blueprint`, across the same `catalog.json`,
`copy.es.json`, `copy.en.json` and validator this epic edits. Neither epic
referenced the other when written — see
`PRPs/completed/epics/agent-blueprint-taxonomy/README.md` for the full epic.

Authoring this epic's content before that rename shipped would have meant
migrating 90 skills instead of 78, and this epic's fresh content getting
rewritten weeks after it landed. Now that the taxonomy has shipped, **PRPs
01–02 below must be rebased onto blueprint vocabulary before they run** —
`catalog.json`'s `jobs[].skills[]` is `jobs[].blueprint` (a single value, not
an array) and the top-level array is `blueprints[]`, not `skills[]`. Neither
PRP's own text has been rewritten for this yet; whoever picks this epic up
needs to reconcile them against the real, current schema first.

---

## Executive Summary & Strategic Advice

### The Question
The Business OS operating model currently features **7 Core Departments** (*Sales*, *Deals*, *Marketing*, *Operations*, *Intelligence*, *Customer*, *Back Office*) comprising 165 staged/always-on jobs. When introducing software development AI agents and skills (code generation, refactoring, PR review, CI/CD, database migrations, security scanning), how should this capability be integrated?

### Strategic Recommendation
Establish **Desarrollo de Software / Software Development** as a **first-class 8th Department** (`software-dev`, Color Token: Indigo `#6366F1`), rather than burying technical capabilities under *Operations* or *Back Office*.

```
                     ┌─────────────────────────────────────────┐
                     │          SOFTWARE DEVELOPMENT           │
                     │          (Department 08)               │
                     └────────────────────┬────────────────────┘
                                          │
       ┌──────────────────────────────────┼──────────────────────────────────┐
       │                                  │                                  │
┌──────▼──────┐                    ┌──────▼──────┐                    ┌──────▼──────┐
│  FOUNDATION │                    │ BUILD & QA  │                    │ DEPLOY &    │
│  (Wave 1)   │                    │ (Wave 2-3)  │                    │ ALWAYS-ON   │
├─────────────┤                    ├─────────────┤                    ├─────────────┤
│ Architecture│                    │ Feature Dev │                    │ CI/CD Deploy│
│ ADRs & Specs│                    │ UI & APIs   │                    │ Security Mon│
│ DB Schemas  │                    │ Auto Tests  │                    │ Health Scans│
└─────────────┘                    └─────────────┘                    └─────────────┘
```

### Strategic Justification

1. **AI-Native Value Engine (Not IT Maintenance)**: In an AI-first organization, software development is not a passive IT back-office cost center—it is an autonomous revenue creation engine. AI agents build internal automations, customer-facing SaaS tools, custom MCP servers, and agent capabilities that directly unlock autonomy across all other 7 departments.
2. **Distinct Autonomy Lifecycle & Waves**: Software engineering adheres to a strict 4-wave rollout lifecycle (Wave 1: Architecture & Specs $\rightarrow$ Wave 2: Scaffolding & Feature Code $\rightarrow$ Wave 3: Automated Testing & Code Review $\rightarrow$ Wave 4: Production Deployment) plus Always-On background flows (security & error sentinels). Mixing these into *Operations* dilutes operational KPIs (customer onboarding, project delivery) with technical software metrics.
3. **Domain Tooling & Agent Isolation**: Software agents require specialized MCP tools (`github`, `cloudrun`, `firebase-mcp-server`, code search, terminal test runners) and strict repository permissions. Giving software dev its own department provides clean RBAC boundaries, dedicated agent personas (`dev-lead`, `code-agent`, `qa-agent`), and audit logs.
4. **Symmetrical Radial Constellation**: The Autonomy Map (`/autonomia`) radial visualizer natively recalculates step angles from $\frac{360^\circ}{7} \approx 51.4^\circ$ to $\frac{360^\circ}{8} = 45.0^\circ$. Software Dev sits naturally adjacent to *Intelligence* (specs/data inputs) and *Operations* (deliverables/hosting), anchored to the central *Knowledge Base* hub.

---

## Comprehensive Impact Matrix Across Business OS

Adding an 8th department touches virtually every surface and subsystem in `business-os-pedrod2g`:

| Subsystem / Surface | Primary File(s) Impacted | Description of Changes Required |
|---|---|---|
| **Autonomia Data Catalog** | `src/features/autonomy/data/catalog.json`<br>`src/features/autonomy/data/copy.es.json`<br>`src/features/autonomy/data/copy.en.json` | Add `software-dev` department entry (`#6366F1`), 20 staged jobs, 4 always-on jobs, 12 core skills, and bilingual strings. |
| **Radial Map Engine** | `src/features/autonomy/components/map/SkyView.tsx`<br>`src/features/autonomy/components/map/useMapEngine.ts`<br>`src/features/autonomy/components/map/DepartmentHub.tsx`<br>`src/features/autonomy/components/map/Spokes.tsx` | Refactor hardcoded `360 / 7` step angles and heptagram geometry to dynamically compute step angles `360 / depts.length` ($45^\circ$ for 8 departments). |
| **Autonomia Views** | `BoardView.tsx`, `DepartmentTabs.tsx`, `Headline.tsx`, `CoverageView.tsx`, `SkillsView.tsx` | Render 8 department tabs, update coverage calculations, filter skills, and apply `--color-dept-software-dev`. |
| **Capabilities & Fleet** | `src/features/capabilities/`<br>`daemon/agents.json`<br>`daemon/skills/software-dev/` | Register software dev skills, add `dev-lead`, `code-agent`, `qa-agent` personas to daemon, link GitHub/CloudRun MCP tools. |
| **Command Deck** | `/deck` (`Overview`, `FleetMap`, `Recall`, `Sessions`) | Show software dev agents in fleet observatory, track coding session transcripts, allow deep recall of architecture decisions. |
| **Board & Projects** | `/board`, `docs/PROJECTS.md`, `/api/openclaw/action` | Support filing software dev tasks under project buckets (`project_id`), binding software dev department jobs to task execution. |
| **Artificial Brain** | `/segundo-cerebro`, `/api/cerebro/memory` | Store Architecture Decision Records (ADRs), API schemas, and codebase topology memories in `MEMORY_ROOT`. |
| **Finances** | `/finanzas`, `/api/finanzas` | Track technical expenses (cloud hosting, GCP, Vercel, Supabase, AI compute API costs) under Software Dev CapEx/OpEx. |
| **Global Styling & i18n** | `src/app/globals.css`, `src/messages/es.json`, `src/messages/en.json` | Add CSS variable `--color-dept-software-dev: #6366F1`, department tab labels, and filter dropdown options. |

---

## Sub-PRP Execution Plan

Revised to **3 PRPs** (2026-08-06) — see the second revision pass above for
why 04 was retired rather than shipped:

1. **[01-catalog-and-types.md](01-catalog-and-types.md)** ✅ — department +
   CSS token + i18n. The radial engine math section was already obsolete
   per the pre-flight audit (nothing to implement, just the department
   entry). Shipped bundled with 02 in one PR — adding a department alone
   trips the validator's frozen counts, same red-build risk the taxonomy
   epic's PRP 01+02 hit.
2. **[02-software-dev-jobs-and-skills.md](02-software-dev-jobs-and-skills.md)** ✅
   — 24 staged jobs (the original 20 + the 4 reclassified always-on ones,
   now genuinely automatable Wave 3-4 work) + 4 new always-on jobs (Strategy/
   Judgment/Quality/Taste, the human-edge work a nightly cron isn't) + 12
   blueprints, full bilingual prose, 100% coverage both locales. Rebased
   onto `blueprints[]` from the start (`agent-blueprint-taxonomy` had
   already shipped when this pass began).
3. **[03-capabilities-and-daemon-agents.md](03-capabilities-and-daemon-agents.md)** ✅
   — 3 `agent_fleet_config` personas scoped to the real tool allowlist (see
   the revision pass above), `blueprint_ids` linking each to the blueprints
   it's built from (all 12 partitioned with no overlap — every one reads
   "filled" the moment the seed migration lands), plus the PRP 04
   verification note (Board/Deck/Chat integration is generic, already
   works, nothing to build). [04-cross-app-integration.md](04-cross-app-integration.md)
   ⛔ retired rather than shipped — see its own retirement note for the
   full per-section audit of what turned out fictional vs. already-generic.

---

## Verification & Acceptance Criteria

- [x] `npm run typecheck` / `npm run test` / `npm run i18n:lint` /
      `npm run build` all pass with 8 departments defined
- [x] `npm run validate:autonomy` (with `AUTONOMY_REQUIRE_FULL_COVERAGE=1`,
      matching CI) passes — 100% bilingual coverage, all invariants, all 6
      negative fixtures
- [x] New data-layer test (`src/features/autonomy/data/index.test.ts`,
      first test for this module) confirms every staged job's blueprint
      resolves and every department has jobs in both locales — caught a
      real false assumption of its own before landing (blueprints can be
      legitimately shared across departments)
- [ ] `/autonomia` SkyView renders an 8-spoke radial constellation with
      smooth snap rotation — no browser in this environment, same standing
      gap every autonomy epic has flagged
- [ ] DepartmentTabs renders "Desarrollo de Software" with the indigo
      indicator and its stage lanes / always-on band — same gap
- [x] `query_jobs`/`query_blueprints` filter cleanly by
      `department: "software-dev"` — code-verified (both actions already
      accept a generic `department` param, confirmed against
      `openclaw/action/route.ts`), not exercised against a live agent turn
- [x] Capabilities → Agents shows the 3 new personas with real "filled"
      blueprint coverage — code-verified (`blueprint_ids` partitions all 12
      blueprints, checked against the real catalog by
      `software-dev-agent-seed.test.ts`); not exercised in a live browser
      session or against a real Supabase project (no project reachable from
      this environment — the standing gap every migration-bearing PRP here
      has flagged)
