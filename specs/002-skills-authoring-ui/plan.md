# Implementation Plan: Skills Authoring UI

**Feature Directory**: [`specs/002-skills-authoring-ui`](file:///c:/repos/business-os-pedrod2g/specs/002-skills-authoring-ui)  
**Spec File**: [`specs/002-skills-authoring-ui/spec.md`](file:///c:/repos/business-os-pedrod2g/specs/002-skills-authoring-ui/spec.md)  
**Branch**: `feat/skills-authoring-ui`  
**Created**: 2026-08-09  

---

## Technical Context

### Existing Code & Patterns
- **Database**: `daemon_skills` table in Supabase (`supabase/migrations/20260809000000_daemon_skills.sql`).
- **Daemon Resolution**: `loadSkill()` + `resolveSkills()` in `daemon/src/agent/skills.ts` (disk ∪ database resolution).
- **Settings Routes**: `src/app/api/settings/agents/route.ts` & `[id]/route.ts` (service-role client, `isOwnerOrAdmin()`, tool validation, daemon reload trigger).
- **Client Hook**: `src/features/agents-admin/hooks/useAgentFleet.ts` (authenticated browser fetch, mutation helpers).
- **UI Components**: `NewAgentForm.tsx` & `AgentDetailModal.tsx` in `src/features/agents-admin/components/`.

---

## Constitution Check

- [x] **Agent-First Architecture**: Work and actions executable via API routes (`/api/settings/skills`).
- [x] **Single Source of Truth**: Data persisted solely in `daemon_skills` (Supabase). No local SQLite.
- [x] **Modular Isolation**: Code modularized inside `src/features/skills-admin/` and API contracts.
- [x] **Bilingual UI**: All user strings localized via `next-intl` catalog in `src/messages/{es,en}.json`.
- [x] **Strict Type Safety**: Strict TypeScript interfaces, no unverified `any` usage.

---

## Generated Design Artifacts

- **Research**: [`research.md`](file:///c:/repos/business-os-pedrod2g/specs/002-skills-authoring-ui/research.md) — API architecture & deletion guards.
- **Data Model**: [`data-model.md`](file:///c:/repos/business-os-pedrod2g/specs/002-skills-authoring-ui/data-model.md) — Custom skill entity & hook types.
- **API Contracts**: [`contracts/skills-settings-api.md`](file:///c:/repos/business-os-pedrod2g/specs/002-skills-authoring-ui/contracts/skills-settings-api.md) — Contract specification for `/api/settings/skills`.
- **Quickstart Guide**: [`quickstart.md`](file:///c:/repos/business-os-pedrod2g/specs/002-skills-authoring-ui/quickstart.md) — Verification & test procedures.

---

## Proposed Changes & File Operations

### 1. API Endpoints
#### [NEW] [route.ts](file:///c:/repos/business-os-pedrod2g/src/app/api/settings/skills/route.ts)
- `GET` (list custom skills) & `POST` (create custom skill) handlers.

#### [NEW] [[id]/route.ts](file:///c:/repos/business-os-pedrod2g/src/app/api/settings/skills/[id]/route.ts)
- `GET`, `PATCH` (update skill), and `DELETE` (soft disable / hard delete guard) handlers.

### 2. State & Components
#### [NEW] [useSkillsFleet.ts](file:///c:/repos/business-os-pedrod2g/src/features/skills-admin/hooks/useSkillsFleet.ts)
- Custom hook providing skill mutation state and API wrappers.

#### [NEW] [NewSkillForm.tsx](file:///c:/repos/business-os-pedrod2g/src/features/skills-admin/components/NewSkillForm.tsx)
- Creation modal form component.

#### [NEW] [SkillEditModal.tsx](file:///c:/repos/business-os-pedrod2g/src/features/skills-admin/components/SkillEditModal.tsx)
- Edit/detail modal component with tools selection and category autocomplete.

#### [MODIFY] [SkillsTab.tsx](file:///c:/repos/business-os-pedrod2g/src/features/capabilities/components/tabs/SkillsTab.tsx)
- Integrate "+ New Skill" button, wire edit/disable modals, and remove deprecated read-only banner.

### 3. Localization & Documentation
#### [MODIFY] [es.json](file:///c:/repos/business-os-pedrod2g/src/messages/es.json) & [en.json](file:///c:/repos/business-os-pedrod2g/src/messages/en.json)
- Add translation keys under `capabilities.skills.*`.

#### [MODIFY] [CAPABILITIES.md](file:///c:/repos/business-os-pedrod2g/docs/CAPABILITIES.md)
- Update documentation table and section to reflect full CRUD functionality for skills.

---

## Verification Plan

### Automated Verification
```bash
npm run typecheck
npm run i18n:lint
npm run test
npm run build
```
