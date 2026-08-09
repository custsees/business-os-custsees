# Tasks: Skills Supabase Backbone

**Input**: Design documents from `/specs/001-skills-supabase-backbone/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`  

## Format: `- [ ] [ID] [P?] [Story?] Description with file path`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story label (US1, US2, US3)
- Exact file paths included in every task description

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Database schema creation and migration framework setup

- [x] T001 Create database migration for `daemon_skills` table in `supabase/migrations/20260809000000_daemon_skills.sql`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T002 Implement gateway-authenticated GET API route in `src/app/api/openclaw/skills-config/route.ts`
- [x] T003 [P] Create remote skills fetch, cache & fallback module in `daemon/src/agent/skills-config.ts`

**Checkpoint**: Foundation ready — user story implementation can now begin

---

## Phase 3: User Story 1 - Custom Skills Storage & Fleet Equipping (Priority: P1) 🎯 MVP

**Goal**: Enable custom skills stored in Supabase to be fetched by the daemon and equipped dynamically by agents.

**Independent Test**: Create a skill row in `daemon_skills`, assign to an agent, trigger `/agents/reload`, and verify agent's allowed tools and persona include the custom skill.

### Implementation for User Story 1

- [x] T004 [P] [US1] Implement `remoteSkillSchema` and update `resolveSkills()` to check remote map before disk in `daemon/src/agent/skills.ts`
- [x] T005 [US1] Thread `remoteSkills` map parameter through `buildProfile()`, `parseAgentsConfig()`, and `parseFetchedFleet()` in `daemon/src/agent/registry-core.ts`
- [x] T006 [US1] Wire `fetchRemoteSkills()` into `initialLoad()` and `refresh()` cycles and expose `getSkillsMap()` getter in `daemon/src/agent/registry.ts`
- [x] T007 [P] [US1] Add unit test cases for `resolveSkills()` remote resolution and fallback in `daemon/test/skills.test.ts`
- [x] T008 [P] [US1] Add unit test cases for `registry-core` profile building with remote skills in `daemon/test/registry.test.ts`

**Checkpoint**: User Story 1 fully functional — custom skills can be fetched and equipped by agents dynamically.

---

## Phase 4: User Story 2 - Fault-Tolerant Skill Caching & Offline Fallback (Priority: P2)

**Goal**: Ensure daemon startup and skill resolution resilience during intermittent app server outages.

**Independent Test**: Populate skills cache, disconnect app API server, reload daemon, and verify clean agent initialization from local cache.

### Implementation for User Story 2

- [x] T009 [US2] Implement atomic local cache write (`writeCachedSkills`) and fallback read (`readCachedSkills`) in `daemon/src/agent/skills-config.ts`
- [x] T010 [US2] Add network failure handling to `registry.ts` to log warnings and restore skills from local cache without taking down agent loading
- [x] T011 [P] [US2] Add unit test cases for unreachable API fallback and cache recovery in `daemon/test/skills.test.ts`

**Checkpoint**: User Stories 1 AND 2 fully functional — remote skills sync with robust offline cache fallback.

---

## Phase 5: User Story 3 - Capabilities Inventory Integrity & Classification (Priority: P3)

**Goal**: Accurately categorize skills as `shipped` vs `custom` across inventory surfaces and fix manifest data errors.

**Independent Test**: Query `/capabilities` inventory and verify file skills read `source: 'shipped'`, DB skills read `source: 'custom'`, and no illegible manifest warnings occur.

### Implementation for User Story 3

- [ ] T012 [P] [US3] Add `skillSource()` helper and update `listSkillNames()` to combine disk and remote sources in `daemon/src/agent/skills.ts`
- [ ] T013 [US3] Update `GET /agents/config` capabilities endpoint to expose combined disk ∪ database skills in `daemon/src/http/routes/agents.ts`
- [ ] T014 [US3] Remove `SHIPPED_SKILLS` hardcoded Set and update `buildSkills()` to iterate both sources in `daemon/src/deck/inventory.ts`
- [ ] T015 [P] [US3] Add missing `name`, `description`, and `category` manifest attributes in `daemon/skills/autonomy-map/skill.json`

**Checkpoint**: All user stories complete — full capabilities inventory integrity restored.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation updates and end-to-end verification

- [ ] T016 [P] Document two-tier shipped vs custom skill model in `daemon/README.md`
- [ ] T017 Execute typechecks (`npm run typecheck`, `cd daemon && npm run typecheck`) and unit test suite (`cd daemon && npm test`) per `quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Phase 1 completion — BLOCKS all user stories
- **User Story 1 (Phase 3)**: Depends on Phase 2 completion — MVP core
- **User Story 2 (Phase 4)**: Depends on Phase 3 completion
- **User Story 3 (Phase 5)**: Depends on Phase 3 completion (can run in parallel with US2 if staffed)
- **Polish (Phase 6)**: Depends on User Stories 1–3 completion

### Parallel Opportunities

- `T003` [P] in Phase 2 can be developed alongside `T002`
- `T004`, `T007`, `T008` [P] in Phase 3 can be worked in parallel
- `T011` [P] in Phase 4 can be written alongside cache logic
- `T012` and `T015` [P] in Phase 5 can be worked independently
- `T016` [P] in Phase 6 can be written in parallel with test verification

---

## Implementation Strategy

### MVP Scope (User Story 1)

1. Complete Phase 1: `T001` (Migration)
2. Complete Phase 2: `T002`, `T003` (API Route & Client Module)
3. Complete Phase 3: `T004`–`T008` (Schema, Threading, Reload & Tests)
4. **Validate**: Test custom skill creation and agent equipping end-to-end
