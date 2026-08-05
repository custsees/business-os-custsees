# EPIC: Software Development Department (`software-dev`)

> **Status:** Proposed Blueprint  
> **Target Release:** Business OS v2.4  
> **Prerequisites:** Autonomy Map Epic (`PRPs/completed/epics/autonomy-map/`), Multi-Agent Epic (`PRPs/completed/epics/multi-agent/`), Capabilities Hub (`PRPs/completed/25-capabilities-hub.md`)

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
