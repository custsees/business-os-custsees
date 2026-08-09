# Tasks: Chat-Native Creation Tools (003-chat-native-creation-tools)

**Input**: Design documents from `/specs/003-chat-native-creation-tools/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`  

## Format: `- [ ] [ID] [P?] [Story?] Description with file path`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story label (US1, US2, US3, US4)
- Exact file paths included in every task description

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Test infrastructure for dynamic import isolation and circular dependency prevention

- [x] T001 [P] Create circular import regression test in `daemon/test/tools-skills-admin.test.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core MCP tool definitions and server action handler required by chat agents

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T002 Implement `case 'create_skill'` payload validation and database insertion in `src/app/api/openclaw/action/route.ts`
- [x] T003 [P] Create `create_skill` MCP tool with dynamic registry import in `daemon/src/agent/tools/skills-admin.ts`
- [x] T004 [P] Create `create_cron` MCP tool with dynamic scheduler import in `daemon/src/agent/tools/cron-admin.ts`
- [x] T005 Register `create_skill` and `create_cron` tools in `daemon/src/agent/tools/index.ts`

**Checkpoint**: Tools created and registered — user story implementation can begin.

---

## Phase 3: User Story 1 - Chat-Native Custom Skill Creation (Priority: P1) 🎯 MVP

**Goal**: Allow operator agents to create custom skills via `/chat` with automatic in-process daemon system prompt reload.

**Independent Test**: Invoke `create_skill` from chat turn, verify skill is created in `daemon_skills` and triggers in-process `registry.reload()`.

### Implementation for User Story 1

- [x] T006 [US1] Wire in-process `registry.reload()` trigger inside `create_skill` execution handler in `daemon/src/agent/tools/skills-admin.ts`

**Checkpoint**: User Story 1 fully functional — agents can create custom skills conversationally.

---

## Phase 4: User Story 2 - Chat-Native Recurring Cron Creation (Priority: P2)

**Goal**: Allow operator agents to create and schedule recurring cron jobs conversationally via `/chat`.

**Independent Test**: Invoke `create_cron` from chat turn, verify job is registered in `crons.json` and scheduled in-process without daemon restart.

### Implementation for User Story 2

- [x] T007 [US2] Wire in-process `scheduler.create()` execution and duplicate ID error handling in `daemon/src/agent/tools/cron-admin.ts`

**Checkpoint**: User Stories 1 AND 2 fully functional — agents can create skills and crons via chat.

---

## Phase 5: User Story 3 - NewCronJobModal Extended Fields UI (Priority: P3)

**Goal**: Enable human users in the web app to select target agent IDs and toggle Telegram delivery when creating cron jobs.

**Independent Test**: Open `NewCronJobModal`, select an agent and enable Telegram toggle, submit and verify created job carries `agentId` and `telegram: true`.

### Implementation for User Story 3

- [x] T008 [P] [US3] Add agent selection `<select>` and Telegram `<input type="checkbox">` fields to `NewCronJobModal.tsx` in `src/features/cron/components/NewCronJobModal.tsx`
- [x] T009 [US3] Ensure `useCronJobs` hook passes `agentId` and `telegram` fields in `src/features/cron/hooks/useCronJobs.ts`

**Checkpoint**: Human UI parity complete for cron creation.

---

## Phase 6: User Story 4 - Safety, Boundaries & Documentation (Priority: P4)

**Goal**: Update documentation tables, tool inventories, and verify persona tool scoping boundaries.

**Independent Test**: Verify `assistant` persona does not receive `create_skill`/`create_cron` in `effectiveAllowedTools`.

### Implementation for User Story 4

- [x] T010 [P] [US4] Update operational guidance table in `AGENTS.md` and tool inventory section in `daemon/README.md`

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Full verification suite execution across daemon and app

- [ ] T011 Execute daemon & app typecheck (`cd daemon && npm run typecheck && cd .. && npm run typecheck`), i18n lint (`npm run i18n:lint`), unit tests (`npm run test`), and Next.js build (`npm run build`) per `quickstart.md`
