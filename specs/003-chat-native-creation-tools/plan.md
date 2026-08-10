# Implementation Plan: Chat-Native Creation Tools (`create_skill`, `create_cron`)

**Feature Directory**: [`specs/003-chat-native-creation-tools`](file:///c:/repos/business-os-pedrod2g/specs/003-chat-native-creation-tools)  
**Spec File**: [`specs/003-chat-native-creation-tools/spec.md`](file:///c:/repos/business-os-pedrod2g/specs/003-chat-native-creation-tools/spec.md)  
**Branch**: `feat/003-chat-native-creation-tools`  
**Created**: 2026-08-09  

---

## Technical Context

### Existing Code & Patterns
- **Daemon Tools**: `daemon/src/agent/tools/tasks.ts` (action runner), `delegate.ts` (dynamic import pattern to avoid circular dependencies).
- **App Action Route**: `src/app/api/openclaw/action/route.ts` (`baseSchema.extend`, switch case dispatch).
- **Scheduler Engine**: `daemon/src/scheduler/scheduler.ts` (`create()`, `writeCronConfig()`).
- **UI Form**: `src/features/cron/components/NewCronJobModal.tsx` (`CronJobInput` submission).

---

## Constitution Check

- [x] **Agent-First Architecture**: Enables agents in `/chat` to create skills and crons via native MCP tools.
- [x] **Single Source of Truth**: Custom skills persisted to Supabase `daemon_skills`, crons managed in daemon scheduler.
- [x] **Modular Isolation**: Daemon tool files created under `daemon/src/agent/tools/`.
- [x] **Bilingual UI**: `NewCronJobModal` additions localized using `next-intl`.
- [x] **Strict Type Safety**: Full TypeScript validation via Zod schemas.

---

## Generated Design Artifacts

- **Research**: [`research.md`](file:///c:/repos/business-os-pedrod2g/specs/003-chat-native-creation-tools/research.md) — Circular import isolation & scheduler lifecycle.
- **Data Model**: [`data-model.md`](file:///c:/repos/business-os-pedrod2g/specs/003-chat-native-creation-tools/data-model.md) — Tool & action schemas.
- **API Contracts**: [`contracts/action-create-skill.md`](file:///c:/repos/business-os-pedrod2g/specs/003-chat-native-creation-tools/contracts/action-create-skill.md) — Contract for `/api/openclaw/action`.
- **Quickstart Guide**: [`quickstart.md`](file:///c:/repos/business-os-pedrod2g/specs/003-chat-native-creation-tools/quickstart.md) — Verification procedures.

---

## Proposed Changes & File Operations

### 1. Daemon MCP Tools
#### [NEW] [skills-admin.ts](file:///c:/repos/business-os-pedrod2g/daemon/src/agent/tools/skills-admin.ts)
- Implement `create_skill` tool with dynamic import of `registry.js`.

#### [NEW] [cron-admin.ts](file:///c:/repos/business-os-pedrod2g/daemon/src/agent/tools/cron-admin.ts)
- Implement `create_cron` tool with dynamic import of `scheduler.js`.

#### [MODIFY] [index.ts](file:///c:/repos/business-os-pedrod2g/daemon/src/agent/tools/index.ts)
- Register `create_skill` and `create_cron` in `businessOsServer` and `BUSINESS_OS_TOOL_IDS`.

### 2. App Action Route & Web UI
#### [MODIFY] [route.ts](file:///c:/repos/business-os-pedrod2g/src/app/api/openclaw/action/route.ts)
- Add `createSkillSchema`, `handleCreateSkill`, and dispatch case `'create_skill'`.

#### [MODIFY] [NewCronJobModal.tsx](file:///c:/repos/business-os-pedrod2g/src/features/cron/components/NewCronJobModal.tsx)
- Add agent selector and Telegram broadcast toggle.

### 3. Documentation & Verification Tests
#### [NEW] [tools-skills-admin.test.ts](file:///c:/repos/business-os-pedrod2g/daemon/test/tools-skills-admin.test.ts)
- Test dynamic import of `tools/index.ts` in isolation to guard against circular dependencies.

#### [MODIFY] [AGENTS.md](file:///c:/repos/business-os-pedrod2g/AGENTS.md) & [README.md](file:///c:/repos/business-os-pedrod2g/daemon/README.md)
- Update operational reference tables and tool inventories.

---

## Verification Plan

### Automated Verification
```bash
cd daemon && npm run typecheck && npm test
cd .. && npm run typecheck && npm run i18n:lint && npm run build
```
