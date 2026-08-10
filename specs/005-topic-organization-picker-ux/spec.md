# Feature Specification: Topic Organization & Picker UX (005-topic-organization-picker-ux)

**Feature Directory**: `specs/005-topic-organization-picker-ux`  
**Created**: 2026-08-09  
**Status**: Draft  

---

## Executive Summary

As the system operator fleet and skills library expand, two organization usability challenges emerge:
1. **Unorganized Tool & Skill Selection**: In agent creation and editing forms (`NewAgentForm.tsx`, `AgentDetailModal.tsx`), tools and skills are displayed as flat, ungrouped, 2-column lists of checkboxes without search capability or human-readable grouping.
2. **Lack of Category Organization for Agents and Crons**: While custom skills support a free-text `category` field with filtering on `Capabilities → Skills`, agents and cron jobs currently lack category classification.

This feature resolves both issues by:
- Formalizing a static tool category taxonomy (`TOOL_CATEGORIES`) in the daemon and exposing `toolCategories` in `GET /agents/config`.
- Grouping tools and skills into labeled, searchable category sections within agent forms.
- Adding a `category` text field to `agent_fleet_config` (via database migration) and `crons.json` schema.
- Integrating `CatalogToolbar` filtering (search + category chips) across the `Agents` and `Automations` tabs for consistent resource discovery.
- Updating `McpTab.tsx` to dynamically derive tool count instead of hardcoding `count: 25`.

---

## User Scenarios & Acceptance Criteria

### User Scenario 1: Grouped & Searchable Tool Picker in Agent Authoring
**Given** an owner or admin configuring an agent persona in `Capabilities → Agents`,  
**When** opening the `+ New Agent` form or editing an existing agent,  
**Then** the tools picker displays tools organized under labeled category headers (e.g. *Tareas y proyectos*, *Calendario*, *Finanzas*, *Autonomía*, *Administración de flota*).  
**And** entering search text dynamically filters visible tool checkboxes by matching tool ID or label.

### User Scenario 2: Categorizing Agents and Filtering in Agents Tab
**Given** an admin creating or editing an agent,  
**When** specifying a category (e.g. `engineering`, `finances`, `operations`),  
**Then** the `category` is persisted to `agent_fleet_config`.  
**And** `AgentsTab.tsx` displays a `CatalogToolbar` allowing users to search agents by name/description and filter by category chip options.

### User Scenario 3: Categorizing Cron Jobs and Filtering in Automations Tab
**Given** an admin creating a new cron job via `NewCronJobModal` or editing an existing job,  
**When** assigning a `category`,  
**Then** the category is saved in the cron configuration payload.  
**And** `CronJobList.tsx` displays a `CatalogToolbar` filtering cron jobs by search query and category chips.

### User Scenario 4: Dynamic MCP Tool Count
**Given** an admin viewing `Capabilities → MCP`,  
**When** observing the registered tool summary,  
**Then** the tool count displays the exact live count derived from `capabilities.tools.length` (replacing the hardcoded `25` count).

---

## Functional Requirements

### 1. Static Tool Category Taxonomy
- Export `TOOL_CATEGORIES` in daemon tool definitions (`daemon/src/agent/tools/index.ts`).
- Categories cover all `BUSINESS_OS_TOOL_IDS`:
  - `tasks`: `create_task`, `update_task`, `query_tasks`, `create_project`, `query_projects`, `update_project`
  - `calendar`: `query_events`, `create_event`
  - `finance`: `add_movement`, `query_finances`, `add_snapshot`, `add_recurring`, `list_finance_documents`, `read_finance_document`, `fetch_finance_document`, `update_finance_document`, `import_movements`, `release_stale_finance_documents`, `query_finance_signals`, `create_finance_account`
  - `notify`: `notify_owner`
  - `local-events`: `query_local_event_sources`, `store_local_events`
  - `memory`: `search_history`, `store_memory`
  - `autonomy`: `query_jobs`, `update_job_status`, `link_job`, `query_blueprints`
  - `fleet-admin`: `create_skill`, `create_cron`
- Expose `toolCategories` in `GET /agents/config` `capabilities` payload.
- Include a unit test enforcing that every `BUSINESS_OS_TOOL_IDS` item belongs to exactly one category.

### 2. Database Migration & Schema Extensions
- Add `category text` column to `agent_fleet_config` table (`supabase/migrations/*_agent_fleet_category.sql`).
- Update `cronJobSchema` in `daemon/src/scheduler/types.ts` with `category?: z.string().optional()`.
- Thread `category` through `/api/settings/agents`, `/api/settings/agents/[id]`, `/api/cron`, and `/api/cron/[id]`.

### 3. Agent & Cron UI Enhancements
- Add `category` text input with autocomplete datalist to `NewAgentForm`, `AgentDetailModal`, and `NewCronJobModal`.
- Integrate `CatalogToolbar` into `AgentsTab.tsx` and `CronJobList.tsx` for unified search and category filtering.
- Rewrite tools and skills pickers in `NewAgentForm` and `AgentDetailModal` with section grouping and instant substring search.
- Update `McpTab.tsx` to dynamically derive tool count from `capabilities.tools.length`.

---

## Key Entities & Schemas

### Database Schema Update (`agent_fleet_config`)

```sql
ALTER TABLE public.agent_fleet_config
  ADD COLUMN IF NOT EXISTS category text;
```

### Cron Job Payload Extension

```typescript
export interface CronJobInput {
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

---

## Success Criteria

1. **Tool Categorization & Search**: 100% of tools in agent form pickers are grouped by category with real-time text filtering.
2. **Unified Filter UX**: `AgentsTab`, `SkillsTab`, and `CronJobList` all use `CatalogToolbar` to provide identical search and category chip filtering.
3. **Partition Test Enforcement**: Automated test fails if any tool in `BUSINESS_OS_TOOL_IDS` is omitted from or duplicated in `TOOL_CATEGORIES`.
4. **Accurate Count Display**: `McpTab.tsx` displays the exact number of active tools dynamically.
5. **Code Quality**: Passes `npm run typecheck` (app + daemon), `npm run test`, `npm run i18n:lint`, and production build cleanly.
