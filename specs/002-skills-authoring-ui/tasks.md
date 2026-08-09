# Tasks: Skills Authoring UI (002-skills-authoring-ui)

**Input**: Design documents from `/specs/002-skills-authoring-ui/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`  

## Format: `- [ ] [ID] [P?] [Story?] Description with file path`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story label (US1, US2, US3, US4)
- Exact file paths included in every task description

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Directory structure and type definitions setup

- [x] T001 Create directory structure and TypeScript type definitions in `src/features/skills-admin/types.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core API endpoints and client state hook required by all UI components

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T002 Implement gateway & role-gated `GET` and `POST` API routes in `src/app/api/settings/skills/route.ts`
- [x] T003 Implement `GET`, `PATCH`, and `DELETE` (soft-disable / hard-delete guard) API routes in `src/app/api/settings/skills/[id]/route.ts`
- [x] T004 [P] Create `useSkillsFleet` custom hook for browser state management and mutations in `src/features/skills-admin/hooks/useSkillsFleet.ts`

**Checkpoint**: API and hook foundation ready — user story implementation can now begin.

---

## Phase 3: User Story 1 - Custom Skill Creation (Priority: P1) 🎯 MVP

**Goal**: Allow owner/admin users to create custom skills via UI modal and persist to Supabase database.

**Independent Test**: Click "+ New Skill", submit valid payload, verify skill appears in skills grid with `source: 'custom'` and triggers daemon reload.

### Implementation for User Story 1

- [x] T005 [P] [US1] Create custom skill creation form component `NewSkillForm.tsx` in `src/features/skills-admin/components/NewSkillForm.tsx`
- [x] T006 [US1] Wire "+ New Skill" button and creation modal state into `SkillsTab.tsx` in `src/features/capabilities/components/tabs/SkillsTab.tsx`

**Checkpoint**: User Story 1 fully functional — custom skills can be created via UI.

---

## Phase 4: User Story 2 - Custom Skill Editing (Priority: P2)

**Goal**: Allow owner/admin users to edit existing custom skills (name, description, category, tools, prompt).

**Independent Test**: Select a custom skill, modify prompt or tool allowlist, save, and verify updates persist and update agent reloads.

### Implementation for User Story 2

- [x] T007 [P] [US2] Create skill detail and edit modal component `SkillEditModal.tsx` in `src/features/skills-admin/components/SkillEditModal.tsx`
- [x] T008 [US2] Wire skill edit modal into `SkillsTab.tsx` in `src/features/capabilities/components/tabs/SkillsTab.tsx`

**Checkpoint**: User Stories 1 AND 2 fully functional — custom skills can be created and edited.

---

## Phase 5: User Story 3 - Custom Skill Disabling & Deleting (Priority: P3)

**Goal**: Allow soft-disabling skills while warning if equipped by active agents, and preventing unsafe hard deletion.

**Independent Test**: Attempt disabling an equipped skill, confirm usage count warning dialog appears, and verify hard delete is blocked if agents use it.

### Implementation for User Story 3

- [x] T009 [US3] Add soft-disable confirmation dialog with agent usage check and hard-delete guard in `src/features/skills-admin/components/SkillEditModal.tsx`

**Checkpoint**: Custom skill lifecycle management complete with safety guards.

---

## Phase 6: User Story 4 - Role Permission & Shipped Skill Boundaries (Priority: P4)

**Goal**: Ensure `member` role users cannot access write paths and shipped file-based skills remain read-only.

**Independent Test**: Verify write UI is hidden for `member` role and for `shipped` skills, and `POST`/`PATCH`/`DELETE` API requests return 403.

### Implementation for User Story 4

- [x] T010 [P] [US4] Add bilingual Spanish and English dictionary keys under `capabilities.skills.*` in `src/messages/es.json` and `src/messages/en.json`
- [x] T011 [US4] Enforce role-gated affordances and shipped skill read-only badges in `SkillsTab.tsx` in `src/features/capabilities/components/tabs/SkillsTab.tsx`

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Documentation updates and build validation

- [ ] T012 [P] Update capabilities documentation table and section in `docs/CAPABILITIES.md`
- [ ] T013 Execute full typecheck (`npm run typecheck`), i18n lint (`npm run i18n:lint`), tests (`npm run test`), and build (`npm run build`) per `quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Phase 1 completion — BLOCKS all user stories
- **User Story 1 (Phase 3)**: Depends on Phase 2 completion — MVP core
- **User Story 2 (Phase 4)**: Depends on Phase 3 completion
- **User Story 3 (Phase 5)**: Depends on Phase 4 completion
- **User Story 4 (Phase 6)**: Depends on Phase 3 completion
- **Polish (Phase 7)**: Depends on all desired user stories being complete

---

## Implementation Strategy

### MVP First (User Story 1 Only)
1. Complete Phase 1: Setup (`T001`)
2. Complete Phase 2: Foundational (`T002`, `T003`, `T004`)
3. Complete Phase 3: User Story 1 (`T005`, `T006`)
4. **Validate**: Test creation flow end-to-end
