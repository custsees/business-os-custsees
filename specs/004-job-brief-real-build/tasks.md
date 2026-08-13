# Tasks: Job Brief → Real Build Handoff (004-job-brief-real-build)

**Input**: Design documents from `/specs/004-job-brief-real-build/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `quickstart.md`  

## Format: `- [ ] [ID] [P?] [Story?] Description with file path`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story label (US1, US2, US3)
- Exact file paths included in every task description

---

## Phase 1: Setup & Feature Branch

- [x] T001 Create and checkout feature branch `feat/004-job-brief-real-build`

---

## Phase 2: Core Implementation (User Story 1 & 2 - Self-Conditional Build Brief)

**Goal**: Extend `buildJobBrief()` to instruct receiving chat agents to check for `create_skill`/`create_cron` tools and offer direct creation with `link_job` evidence.

- [x] T002 [US1] Extend `askBody` prompt text in `src/features/autonomy/lib/job-brief.ts` across `es` and `en` locales with self-conditional `create_skill` / `create_cron` / `link_job` instructions
- [x] T003 [US1] [US2] Update unit test assertions in `src/features/autonomy/lib/job-brief.test.ts` verifying `es` and `en` brief text contains `create_skill`, `create_cron`, and `link_job`

---

## Phase 3: Documentation & Verification

- [x] T004 Update status in `PRPs/completed/epics/fleet-self-service-authoring/04-job-brief-real-build.md` to `Completed & Verified`
- [x] T005 Run full verification suite (`npm run typecheck`, `npm run i18n:lint`, `npm run test`, `npm run build`)
