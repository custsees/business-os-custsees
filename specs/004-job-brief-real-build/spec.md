# Feature Specification: Job Brief → Real Build Handoff (004-job-brief-real-build)

**Feature Directory**: `specs/004-job-brief-real-build`  
**Created**: 2026-08-09  
**Status**: Draft  

---

## Executive Summary

When a user clicks "Build this job" on the Autonomia progress board (`/autonomia`), the system generates a structured brief in the chat composer using `buildJobBrief()`. Currently, the generated brief instructs the receiving agent to break down the job into backlog tasks via `create_task`. With PRP 03 shippng chat-native creation tools (`create_skill` and `create_cron`), operator agents can now build automation components directly in chat.

This feature extends `buildJobBrief()`'s prompt generation in `src/features/autonomy/lib/job-brief.ts` (both English and Spanish locales). The brief now explicitly instructs the receiving agent to check if it possesses `create_skill` and `create_cron` tools. If available and the job scope fits a skill/schedule automation, the agent offers to build the skill/cron directly and link proof of work using `link_job`. If the agent lacks those tools or custom application code is required, it falls back cleanly to task filing.

---

## User Scenarios & Acceptance Criteria

### User Scenario 1: Handoff Brief to an Operator Agent with Build Tools
**Given** an owner or admin user reviewing an unfulfilled job on `/autonomia`,  
**When** the user clicks "Build this job" and selects an operator agent possessing `create_skill` and `create_cron`,  
**Then** the prefilled chat brief contains self-conditional instructions directing the agent to:
  1. Check for `create_skill` and `create_cron` tool availability.
  2. Directly construct the skill and schedule if applicable.
  3. Invoke `link_job` with kind `skill` or `cron` to register proof of work.  
**And** the agent can execute the build directly without forcing the human to manually configure skills in settings.

### User Scenario 2: Handoff Brief to a Restricted Agent without Build Tools
**Given** a user clicking "Build this job" and selecting a restricted agent persona (e.g. `assistant`) that does not possess creation tools,  
**When** the brief is submitted in chat,  
**Then** the agent reads the self-conditional instruction, recognizes it lacks `create_skill`/`create_cron`, and falls back gracefully to creating Kanban backlog tasks via `create_task`.

### User Scenario 3: Re-briefing an Existing Job with Progress History
**Given** an autonomy job that already has open or completed tasks,  
**When** the user re-briefs the job via "Build this job",  
**Then** the brief retains existing re-brief warning headers while incorporating the new direct-build instructions in both `es` and `en` locales.

---

## Functional Requirements

### 1. Self-Conditional Build Prompt Generation in `buildJobBrief()`
- Extend `buildJobBrief()` in `src/features/autonomy/lib/job-brief.ts` across both locale branches (`es` and `en`).
- Append a conditional instruction block following the task-filing paragraph.
- **Spanish Copy Specification**:
  Instructs the agent to check for `create_skill` and `create_cron` before filing tasks. If available and achievable as a skill + schedule, create them directly, then call `link_job` with kind `skill` or `cron` pointing to the created items. Otherwise, fall back to filing tasks.
- **English Copy Specification**:
  Instructs the agent to check for `create_skill` and `create_cron` before filing tasks. If available and achievable as a skill + schedule, create them directly, then call `link_job` with kind `skill` or `cron` pointing to the created items. Otherwise, fall back to filing tasks.

### 2. Unit Testing & Snapshot Verification
- Extend `src/features/autonomy/lib/job-brief.test.ts` to test that generated briefs for both `es` and `en` locales contain:
  - `create_skill`
  - `create_cron`
  - `link_job`
- Ensure all existing unit tests in `job-brief.test.ts` pass without regressions.

---

## Key Entities & Schemas

### Updated `job-brief.ts` Prompt Structure (Conceptual Output)

```text
---
Autonomy job: Financial Statement Audit
Department: Finances
...

Instructions for the Agent:
1. Break down this job into actionable tasks using create_task...
2. Before filing tasks, check whether you have the `create_skill` and `create_cron` tools available. If you do, and this job's scope is achievable as a skill + a schedule, offer to build it directly: create the skill, create the cron on an appropriate schedule, then call `link_job` with kind `skill` or `cron` pointing at what you built. Only fall back to filing tasks if you don't have these tools or if custom code is required.
---
```

---

## Success Criteria

1. **Self-Conditional Instructions**: 100% of generated briefs on `/autonomia` include the new `create_skill` / `create_cron` / `link_job` instruction in the active locale (`es` / `en`).
2. **Clean Fallback**: Agents without creation tools execute standard task-filing without attempting invalid tool calls or producing errors.
3. **Zero UI Regressions**: `BuildJobButton.tsx` and `/autonomia` rendering remain untouched, retaining 100% existing functionality.
4. **Code Quality**: Passes `npm run typecheck`, `npm run test`, `npm run i18n:lint`, and production build cleanly.
