# Research: Topic Organization & Picker UX (005-topic-organization-picker-ux)

## Decisions & Technical Rationale

### 1. Static Tool Category Definition & Partition Enforcement
- **Decision**: Define static `TOOL_CATEGORIES` export in `daemon/src/agent/tools/index.ts` mapping every tool in `BUSINESS_OS_TOOL_IDS` to exactly one category ID and label.
- **Rationale**: `BUSINESS_OS_TOOL_IDS` is already organized in logical clusters (tasks, projects, calendar, finance, etc.). Formalizing this into a structured taxonomy enables UI grouping while preventing orphan or duplicate tool declarations via an automated unit test.

### 2. Database Schema Extension for Agent Fleet Config
- **Decision**: Add `category text` column to `agent_fleet_config` table via a new Supabase migration (`supabase/migrations/20260809000000_agent_fleet_category.sql`).
- **Rationale**: Free-text `category` matches the exact pattern used by skills (`skill.json` `category`), avoiding restrictive enums and supporting dynamic user-authored categories.

### 3. Shared Toolbar Reuse (`CatalogToolbar`)
- **Decision**: Reuse `src/features/deck/components/library/CatalogToolbar.tsx` in `AgentsTab.tsx` and `CronJobList.tsx`.
- **Rationale**: `CatalogToolbar` provides generic search, category chip filtering, and count summary UI. Reusing it ensures visual and functional consistency across Skills, Agents, and Automations tabs.

### 4. Dynamic MCP Count in `McpTab.tsx`
- **Decision**: Update `src/features/capabilities/components/tabs/McpTab.tsx` to display `capabilities.tools.length` dynamically instead of a hardcoded string `count: 25`.
- **Rationale**: Keeps MCP server status reporting accurate as tools are added or modified.

### 5. Skills-first authoring hierarchy
- **Decision**: Retain direct tool grants in the runtime model but place them
  behind a collapsed advanced disclosure in all agent-authoring flows. Make
  Skills the primary, outcome-level control and initialize new agents with
  restricted direct access.
- **Rationale**: A Skill owns reusable guidance and may grant its required
  tools. A direct tool is still essential for one-off capabilities and narrow
  technical boundaries, but asking a non-technical owner to choose both as
  peer controls creates an unnecessary and potentially unsafe decision.
- **Boundary**: `tools: null` continues to grant only the daemon's built-in
  static tool ceiling. It never grants a Connected Action; Actions retain their
  own explicit direct/Skill-derived grant logic.
