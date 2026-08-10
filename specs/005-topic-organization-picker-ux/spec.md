# Feature Specification: Topic Organization & Picker UX (005-topic-organization-picker-ux)

**Feature Directory**: `specs/005-topic-organization-picker-ux`
**Created**: 2026-08-09
**Status**: Completed — amended 2026-08-10 (skills-first authoring)

---

## Executive Summary

This feature organizes the growing fleet catalog and makes agent authoring
understandable for non-technical owners. Skills and direct tools are both valid
runtime grant sources, but they are not equal user decisions: a Skill is an
outcome-level package of guidance and required capabilities, while a direct
tool is a technical exception.

The feature:

- formalizes a static daemon tool-category taxonomy and exposes it through
  `GET /agents/config`;
- adds topic categories and shared filtering for agents and automations;
- makes Skills the primary “what this agent can do” authoring control;
- keeps direct tools and broad built-in access available as explicit advanced,
  additive controls; and
- shows the resulting effective access separately from its sources.

## User Scenarios & Acceptance Criteria

### User Scenario 1: Skills-first Agent Access

**Given** an owner or admin configuring an agent in `Capabilities → Agents`,
**When** they create an agent, edit an agent, or review a hired blueprint,
**Then** Skills appear first under “What this agent can do,” with copy that
explains a Skill supplies both guidance and its required capabilities.

**And** direct tools and broad built-in access appear only under a collapsed
“Advanced: extra system capabilities” section.

**And** direct access is described as additive access for a capability outside
the selected Skills, not as a competing alternative to Skills.

**And** a newly created agent starts with restricted direct access (`tools: []`),
not broad built-in access (`tools: null`). Existing agents retain their stored
configuration.

**And** advanced direct tools are grouped by category and searchable wherever
the live tool-category catalog is available.

**And** the agent detail view distinguishes equipped Skills, direct system
access, and effective combined system access.

### User Scenario 2: Categorizing Agents and Filtering the Agents Tab

**Given** an admin creating or editing an agent,
**When** they assign a free-text category such as `engineering`, `finances`, or
`operations`,
**Then** that category is persisted to `agent_fleet_config`.

**And** the Agents tab provides the shared `CatalogToolbar` search and category
filtering experience.

### User Scenario 3: Categorizing and Filtering Automations

**Given** an admin creating or editing a cron job,
**When** they assign a category,
**Then** it is saved in the cron configuration payload.

**And** the Automations tab provides the shared `CatalogToolbar` search and
category filtering experience.

### User Scenario 4: Accurate MCP Tool Count

**Given** an admin viewing `Capabilities → MCP`,
**When** they view the internal capability-server summary,
**Then** the tool count is derived from `capabilities.tools.length`, not a
hardcoded literal.

## Functional Requirements

### 1. Tool Category Taxonomy

- `daemon/src/agent/tools/index.ts` exports `TOOL_CATEGORIES`.
- Every `BUSINESS_OS_TOOL_IDS` entry belongs to exactly one category:
  `tasks`, `calendar`, `finance`, `notify`, `local-events`, `memory`,
  `autonomy`, or `fleet-admin`.
- `GET /agents/config` exposes both flat `tools` and grouped
  `toolCategories`.
- An automated test fails for an omitted or duplicate tool category entry.

### 2. Agent and Cron Categories

- `agent_fleet_config` has an append-only `category text` column.
- `cronJobSchema` accepts an optional `category`.
- Agent and cron create/update routes preserve the field.
- Agent and cron lists reuse `CatalogToolbar` for search and category chips.

### 3. Skills-first Access Controls

- The direct-tool data model remains `tools: string[] | null`:
  `[]` means no direct static tools and `null` means the broad static built-in
  set. This distinction is unchanged and needs no migration.
- The daemon resolves effective static access as the union of direct tools and
  tools supplied by equipped Skills, capped by the daemon allowlist.
- New-agent authoring initializes direct tools as `[]`.
- Skills precede direct access in `NewAgentForm`, `AgentDetailModal`, and
  `AgentReviewScreen`.
- Direct tools and the broad built-in toggle are collapsed under the advanced
  disclosure and use plain-language additive copy.
- Connected Actions remain a separate explicit grant axis. Broad static access
  never grants a Connected Action.

### 4. Localization and Display

- New user-facing copy is present in both `src/messages/es.json` and
  `src/messages/en.json`.
- The agent detail surface labels effective, direct, and Skill-derived context
  without presenting them as duplicate configuration controls.

## Key Entities & Schemas

```sql
ALTER TABLE public.agent_fleet_config
  ADD COLUMN IF NOT EXISTS category text;
```

```ts
interface CronJobInput {
  id: string
  schedule: string
  prompt: string
  label?: string
  category?: string
  agentId?: string
  telegram?: TelegramConfig
  silent?: boolean
}
```

## Success Criteria

1. Skills are the first access decision in every agent-authoring flow; direct
   access is collapsed, additive, and advanced.
2. New agents are least-privilege by default while existing agents retain their
   stored access configuration.
3. Every direct tool shown in a live category-enabled picker is grouped and
   searchable.
4. Agent, Skill, and Automation catalogs offer the same category-filtering
   pattern.
5. The MCP view shows the exact live static tool count.
6. The tool-category partition test, app typecheck, i18n lint, tests, and
   production build complete without errors; browser validation confirms the
   three agent-authoring surfaces.
