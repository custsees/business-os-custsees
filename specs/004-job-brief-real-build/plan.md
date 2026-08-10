# Implementation Plan: Job Brief → Real Build Handoff (004-job-brief-real-build)

**Feature Directory**: [`specs/004-job-brief-real-build`](file:///c:/repos/business-os-pedrod2g/specs/004-job-brief-real-build)  
**Spec File**: [`specs/004-job-brief-real-build/spec.md`](file:///c:/repos/business-os-pedrod2g/specs/004-job-brief-real-build/spec.md)  
**Branch**: `feat/004-job-brief-real-build`  
**Created**: 2026-08-09  

---

## Technical Context

### Existing Code & Patterns
- `src/features/autonomy/lib/job-brief.ts` — `buildJobBrief(job, locale, existingWork)` function generating structured markdown briefs for `/autonomia`.
- `src/features/autonomy/lib/job-brief.test.ts` — Comprehensive unit test suite asserting brief format and localization.

---

## Constitution Check

- [x] **Agent-First Architecture**: Empowers agents receiving briefs in `/chat` to build automation components natively.
- [x] **Minimal Blast Radius**: Confined to 1 implementation file (`job-brief.ts`) and 1 test file (`job-brief.test.ts`).
- [x] **Bilingual Support**: Prompt text localized cleanly in both `es` and `en`.
- [x] **Graceful Degradation**: Self-conditional prompt ensures restricted agents safely fall back to Kanban task creation.

---

## Generated Design Artifacts

- **Research**: [`research.md`](file:///c:/repos/business-os-pedrod2g/specs/004-job-brief-real-build/research.md) — Prompt design & self-conditional execution.
- **Data Model**: [`data-model.md`](file:///c:/repos/business-os-pedrod2g/specs/004-job-brief-real-build/data-model.md) — Prompt text schemas.
- **Quickstart Guide**: [`quickstart.md`](file:///c:/repos/business-os-pedrod2g/specs/004-job-brief-real-build/quickstart.md) — Verification commands and manual testing flow.

---

## Proposed Changes & File Operations

### 1. Autonomy Brief Generator
#### [MODIFY] [job-brief.ts](file:///c:/repos/business-os-pedrod2g/src/features/autonomy/lib/job-brief.ts)
- Extend `askBody` prompt text in both `es` and `en` locale branches with self-conditional instructions referencing `create_skill`, `create_cron`, and `link_job`.

### 2. Unit Tests
#### [MODIFY] [job-brief.test.ts](file:///c:/repos/business-os-pedrod2g/src/features/autonomy/lib/job-brief.test.ts)
- Add test assertions verifying that generated briefs contain `create_skill`, `create_cron`, and `link_job` instructions in both `es` and `en` locales.

---

## Verification Plan

### Automated Verification
```bash
npm run test -- src/features/autonomy/lib/job-brief.test.ts
npm run typecheck
npm run i18n:lint
npm run build
```
