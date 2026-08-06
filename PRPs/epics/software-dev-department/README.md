# EPIC: Software Development Department (`software-dev`)

> **Status:** Proposed Blueprint — ⚠️ **needs a revision pass before execution**  
> **Target Release:** Business OS v2.4  
> **Prerequisites:** Autonomy Map Epic (`PRPs/completed/epics/autonomy-map/`), Multi-Agent Epic (`PRPs/completed/epics/multi-agent/`), Capabilities Hub (`PRPs/completed/25-capabilities-hub.md`), **`PRPs/completed/epics/agent-blueprint-taxonomy/` (shipped 2026-08-05 — PRPs 01–02 here still need rebasing onto its blueprint vocabulary, see below)**

---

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

This Epic is split into **4 sequential, testable PRPs**:

1. **[01-catalog-and-types.md](file:///c:/repos/business-os-pedrod2g/PRPs/epics/software-dev-department/01-catalog-and-types.md)**  
   *Catalog Schema, Dynamic Radial Engine Math, CSS Accent Tokens & i18n*  
   Refactors hardcoded 7-department math in `SkyView.tsx`, `useMapEngine.ts`, and `Spokes.tsx` to dynamic $N$-department math. Adds `software-dev` entry to `catalog.json` and CSS tokens.

2. **[02-software-dev-jobs-and-skills.md](file:///c:/repos/business-os-pedrod2g/PRPs/epics/software-dev-department/02-software-dev-jobs-and-skills.md)**  
   *Software Dev Jobs & Skills Catalog Content (Waves 1-4 & Always-On)*  
   Defines the complete catalog of 20 staged jobs, 4 always-on background jobs, 12 skills, and 5 archetypes in Spanish and English.

3. **[03-capabilities-and-daemon-agents.md](file:///c:/repos/business-os-pedrod2g/PRPs/epics/software-dev-department/03-capabilities-and-daemon-agents.md)**  
   *Daemon Agent Fleet, Skill Modules, & MCP Tool Bindings*  
   Adds `dev-lead`, `code-agent`, and `qa-agent` to `daemon/agents.json`. Creates daemon skill files for `code-reviewer`, `feature-builder`, and `ci-cd-architect`. Integrates GitHub and Cloud Run MCP tools.

4. **[04-cross-app-integration.md](file:///c:/repos/business-os-pedrod2g/PRPs/epics/software-dev-department/04-cross-app-integration.md)**  
   *Cross-App Integration (Board/Projects, Deck, Brain, Finances, & Chat Routing)*  
   Connects software dev jobs to task creation APIs, Command Deck fleet views, Artificial Brain ADR nodes, and financial software expense tracking.

---

## Verification & Acceptance Criteria

- [ ] `npm run typecheck` passes cleanly with 8 departments defined in types.
- [ ] `npm run build` succeeds without warnings or missing i18n translation keys.
- [ ] `/autonomia` SkyView renders an 8-spoke radial constellation ($45^\circ$ angles) with smooth snap rotation.
- [ ] DepartmentTabs renders 8 tabs; selecting "Desarrollo de Software" displays the software dev stage lanes and always-on band.
- [ ] Daemon `get_jobs` tool filters cleanly by `department: "software-dev"`.
- [ ] Capabilities view displays software dev skills and agent cards.
- [ ] Command Deck displays active coding sessions and software dev agent logs.
