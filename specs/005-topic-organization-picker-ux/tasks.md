# Tasks: Topic Organization & Picker UX (005-topic-organization-picker-ux)

**Input**: Design documents from `/specs/005-topic-organization-picker-ux/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `quickstart.md`  

## Format: `- [ ] [ID] [P?] [Story?] Description with file path`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story label (US1, US2, US3, US4)
- Exact file paths included in every task description

---

## Phase 1: Setup & Database Migration

**Purpose**: Database schema updates for agent fleet category persistence

- [x] T001 [P] Create database migration `supabase/migrations/20260809010000_agent_fleet_category.sql` adding `category text` column to `agent_fleet_config`

---

## Phase 2: Foundational Data & Daemon Routing (Blocking Prerequisites)

**Purpose**: Taxonomy definitions, API contracts, and data hook extensions

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T002 [P] Define and export `TOOL_CATEGORIES` taxonomy array in `daemon/src/agent/tools/index.ts`
- [x] T003 [P] Create partition unit test `daemon/test/tools-categories.test.ts` verifying all `BUSINESS_OS_TOOL_IDS` are categorized without orphans or duplicates
- [x] T004 Include `toolCategories` in `GET /agents/config` `capabilities` payload in `daemon/src/http/routes/agents.ts`
- [x] T005 [P] Add `category?: z.string().optional()` to `cronJobSchema` in `daemon/src/scheduler/types.ts`
- [x] T006 Thread `category` through `/api/settings/agents` and `/api/settings/agents/[id]` in `src/app/api/settings/agents/route.ts` and `src/app/api/settings/agents/[id]/route.ts`
- [x] T007 Thread `category` through `/api/cron` and `/api/cron/[id]` in `src/app/api/cron/route.ts` and `src/app/api/cron/[id]/route.ts`
- [x] T008 Update `useAgentFleet.ts` and `useCronJobs.ts` interfaces with `category` and `toolCategories` in `src/features/agents-admin/hooks/useAgentFleet.ts` and `src/features/cron/hooks/useCronJobs.ts`

**Checkpoint**: Core data contracts and backend routes updated — UI task implementation can begin.

---

## Phase 3: User Story 1 - Grouped & Searchable Pickers in Agent Forms (Priority: P1) 🎯 MVP

**Goal**: Transform flat checkbox grids into categorized, searchable tool and skill pickers in agent creation/edit modals.

**Independent Test**: Open `NewAgentForm` or `AgentDetailModal`, verify tools are grouped by category headers with live search filtering, and skills are grouped by skill category.

### Implementation for User Story 1

- [x] T009 [US1] Rewrite tools and skills pickers with category sections and search input in `src/features/agents-admin/components/NewAgentForm.tsx` and `src/features/agents-admin/components/AgentDetailModal.tsx`

**Checkpoint**: User Story 1 functional — agent form pickers are grouped and searchable.

---

## Phase 4: User Story 2 - Agent Categorization & AgentsTab Filtering (Priority: P2)

**Goal**: Allow assigning categories to agents and filtering agents on `Capabilities → Agents`.

**Independent Test**: Assign category to agent, verify category chip appears in `CatalogToolbar` on `AgentsTab.tsx` and filters agent list.

### Implementation for User Story 2

- [x] T010 [US2] Add `category` text input with autocomplete datalist to `src/features/agents-admin/components/NewAgentForm.tsx` and `src/features/agents-admin/components/AgentDetailModal.tsx`
- [x] T011 [US2] Integrate `CatalogToolbar` for search and category chip filtering in `src/features/agents-admin/components/AgentsTab.tsx`

**Checkpoint**: User Story 2 functional — agents can be categorized and filtered.

---

## Phase 5: User Story 3 - Cron Categorization & AutomationsTab Filtering (Priority: P3)

**Goal**: Allow assigning categories to cron jobs and filtering automations on `Capabilities → Automations`.

**Independent Test**: Create/edit cron with category, verify category chip appears in `CatalogToolbar` on `CronJobList.tsx` and filters cron jobs.

### Implementation for User Story 3

- [x] T012 [P] [US3] Add `category` text input field to `src/features/cron/components/NewCronJobModal.tsx`
- [x] T013 [US3] Integrate `CatalogToolbar` for search and category chip filtering in `src/features/cron/components/CronJobList.tsx`

**Checkpoint**: User Story 3 functional — cron jobs can be categorized and filtered.

---

## Phase 6: User Story 4 - Dynamic MCP Count & i18n Localization (Priority: P4)

**Goal**: Replace static tool count on MCP tab with dynamic count and add bilingual copy for categories.

**Independent Test**: Open `Capabilities → MCP`, verify tool count matches total live tools dynamically.

### Implementation for User Story 4

- [x] T014 [P] [US4] Update `McpTab.tsx` to derive tool count dynamically from `capabilities.tools.length` in `src/features/capabilities/components/tabs/McpTab.tsx`
- [x] T015 Add category labels and field placeholders to `src/messages/es.json` and `src/messages/en.json`

---

## Phase 7: Polish & Cross-Cutting Verification

**Purpose**: Execute complete verification suite across daemon and app

- [x] T016 Execute daemon & app typecheck (`cd daemon && npm run typecheck && cd .. && npm run typecheck`), i18n lint (`npm run i18n:lint`), unit tests (`npm run test`), and Next.js build (`npm run build`)

## Phase 8: Skills-First Authoring Amendment (2026-08-10)

**Purpose**: Preserve the runtime union of direct tools and Skill tools without making non-technical owners choose between overlapping technical controls.

- [x] T017 Make Skills the primary “what this agent can do” control and default new agents to restricted direct access in `src/features/agents-admin/components/NewAgentForm.tsx`
- [x] T018 Move direct tools and broad built-in access behind a clearly explained advanced section in `NewAgentForm.tsx`, `AgentDetailModal.tsx`, and `AgentReviewScreen.tsx`
- [x] T019 Distinguish equipped Skills, direct access, and effective combined access in `AgentDetailModal.tsx`; add bilingual copy in `src/messages/en.json` and `src/messages/es.json`
- [ ] T020 Verify the skills-first authoring amendment with app typecheck, i18n lint, and a browser click-through of each agent-authoring surface
- [x] T021 Replace superseded peer-picker acceptance wording in `spec.md` with the normative skills-first behavior
