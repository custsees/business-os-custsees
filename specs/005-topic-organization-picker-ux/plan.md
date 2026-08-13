# Implementation Plan: Topic Organization & Picker UX (005-topic-organization-picker-ux)

**Feature Directory**: [`specs/005-topic-organization-picker-ux`](file:///c:/repos/business-os-pedrod2g/specs/005-topic-organization-picker-ux)  
**Spec File**: [`specs/005-topic-organization-picker-ux/spec.md`](file:///c:/repos/business-os-pedrod2g/specs/005-topic-organization-picker-ux/spec.md)  
**Branch**: `feat/005-topic-organization-picker-ux`  
**Created**: 2026-08-09  

---

## Technical Context

### Existing Code & Patterns
- `daemon/src/agent/tools/index.ts` — `BUSINESS_OS_TOOL_IDS` flat tool list.
- `src/features/agents-admin/components/NewAgentForm.tsx` & `AgentDetailModal.tsx` — Flat grid pickers for tools and skills.
- `src/features/deck/components/library/CatalogToolbar.tsx` — Reusable search and chip filter component used by `SkillsTab.tsx`.
- `src/features/capabilities/components/tabs/McpTab.tsx` — Displays static tool count.

---

## Constitution Check

- [x] **Single Source of Truth**: `BUSINESS_OS_TOOL_IDS` remains the authoritative flat tool list; `TOOL_CATEGORIES` partitions it.
- [x] **Database Isolation**: `category text` added to `agent_fleet_config` via append-only migration.
- [x] **Bilingual Support**: Tool category names localized using `next-intl`.
- [x] **UI Consistency**: Reuses `CatalogToolbar` across Skills, Agents, and Automations tabs.

---

## Generated Design Artifacts

- **Research**: [`research.md`](file:///c:/repos/business-os-pedrod2g/specs/005-topic-organization-picker-ux/research.md) — Category taxonomy & partition enforcement.
- **Data Model**: [`data-model.md`](file:///c:/repos/business-os-pedrod2g/specs/005-topic-organization-picker-ux/data-model.md) — Schemas & API contracts.
- **Quickstart Guide**: [`quickstart.md`](file:///c:/repos/business-os-pedrod2g/specs/005-topic-organization-picker-ux/quickstart.md) — Verification workflow.

---

## Proposed Changes & File Operations

### 1. Database Migration
#### [NEW] [20260809000000_agent_fleet_category.sql](file:///c:/repos/business-os-pedrod2g/supabase/migrations/20260809000000_agent_fleet_category.sql)
- Add `category text` column to `agent_fleet_config`.

### 2. Daemon Tools & Partition Test
#### [MODIFY] [index.ts](file:///c:/repos/business-os-pedrod2g/daemon/src/agent/tools/index.ts)
- Define and export `TOOL_CATEGORIES`.

#### [NEW] [tools-categories.test.ts](file:///c:/repos/business-os-pedrod2g/daemon/test/tools-categories.test.ts)
- Test enforcing exact partition of `BUSINESS_OS_TOOL_IDS` in `TOOL_CATEGORIES`.

#### [MODIFY] [agents.ts](file:///c:/repos/business-os-pedrod2g/daemon/src/http/routes/agents.ts)
- Include `toolCategories` in `GET /agents/config` `capabilities` response.

#### [MODIFY] [types.ts](file:///c:/repos/business-os-pedrod2g/daemon/src/scheduler/types.ts)
- Add `category?: z.string().optional()` to `cronJobSchema`.

### 3. App API Routes & Hooks
#### [MODIFY] [route.ts](file:///c:/repos/business-os-pedrod2g/src/app/api/settings/agents/route.ts) & [[id]/route.ts](file:///c:/repos/business-os-pedrod2g/src/app/api/settings/agents/[id]/route.ts)
- Thread `category` through create and update endpoints.

#### [MODIFY] [route.ts](file:///c:/repos/business-os-pedrod2g/src/app/api/cron/route.ts) & [[id]/route.ts](file:///c:/repos/business-os-pedrod2g/src/app/api/cron/[id]/route.ts)
- Thread `category` through cron endpoints.

#### [MODIFY] [useAgentFleet.ts](file:///c:/repos/business-os-pedrod2g/src/features/agents-admin/hooks/useAgentFleet.ts)
- Add `category` and `toolCategories` to interfaces.

#### [MODIFY] [useCronJobs.ts](file:///c:/repos/business-os-pedrod2g/src/features/cron/hooks/useCronJobs.ts)
- Add `category` to `CronJob` and `CronJobInput` interfaces.

### 4. UI Components & Localization
#### [MODIFY] [NewAgentForm.tsx](file:///c:/repos/business-os-pedrod2g/src/features/agents-admin/components/NewAgentForm.tsx) & [AgentDetailModal.tsx](file:///c:/repos/business-os-pedrod2g/src/features/agents-admin/components/AgentDetailModal.tsx)
- Group tools by category with search input; group skills by category; add `category` input with datalist.

#### [MODIFY] [AgentsTab.tsx](file:///c:/repos/business-os-pedrod2g/src/features/agents-admin/components/AgentsTab.tsx)
- Integrate `CatalogToolbar` for search and category filtering.

#### [MODIFY] [NewCronJobModal.tsx](file:///c:/repos/business-os-pedrod2g/src/features/cron/components/NewCronJobModal.tsx)
- Add `category` input field.

#### [MODIFY] [CronJobList.tsx](file:///c:/repos/business-os-pedrod2g/src/features/cron/components/CronJobList.tsx)
- Integrate `CatalogToolbar` for search and category filtering.

#### [MODIFY] [McpTab.tsx](file:///c:/repos/business-os-pedrod2g/src/features/capabilities/components/tabs/McpTab.tsx)
- Derive tool count dynamically.

#### [MODIFY] [es.json](file:///c:/repos/business-os-pedrod2g/src/messages/es.json) & [en.json](file:///c:/repos/business-os-pedrod2g/src/messages/en.json)
- Add category labels and placeholders.

---

## Verification Plan

### Automated Verification
```bash
cd daemon && npm run typecheck && npm test
cd .. && npm run typecheck && npm run i18n:lint && npm run test && npm run build
```

---

## Skills-first authoring amendment (2026-08-10)

The original plan correctly preserves the daemon's direct-tool-plus-Skill-tool
union. The UI plan is amended so the runtime model does not become a confusing
owner decision:

- Keep `tools: string[] | null` unchanged in storage and daemon resolution.
  `null` remains broad static built-in access; `[]` remains no direct static
  access. No migration is required.
- `NewAgentForm` initializes `tools` as `[]` (restricted) and serializes it as
  such unless the administrator explicitly enables broad access.
- Render the Skills selector before direct capabilities. The direct picker and
  broad access toggle live in a collapsed advanced disclosure and use additive
  language.
- Apply the same hierarchy to the existing-agent modal and blueprint hire
  review screen. The detail view exposes the direct, Skill, and effective
  access concepts separately.
- Connected Actions remain out of this static-access control. Their explicit
  direct/Skill grant mechanism and `tools: null` boundary remain governed by
  `006-connection-action-builder`.
