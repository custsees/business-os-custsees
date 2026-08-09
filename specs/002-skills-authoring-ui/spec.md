# Feature Specification: Skills Authoring UI

**Feature Directory**: `specs/002-skills-authoring-ui`  
**Created**: 2026-08-09  
**Status**: Draft  

---

## Executive Summary

Currently, `Capabilities → Skills` is a read-only viewer displaying shipped file-based skills alongside custom database-backed skills. While agents and crons have full self-service authoring capabilities in the web app, custom skills cannot be created, edited, or disabled by non-technical system owners or admins without direct database/file access.

This feature enables full self-service management for custom skills in the `Capabilities → Skills` interface, providing API CRUD endpoints (`/api/settings/skills`), React state management hooks (`useSkillsFleet`), and UI modals (`NewSkillForm`, `SkillEditModal`) guarded by `owner`/`admin` role permissions. Shipped file-based skills will remain read-only as code artifacts.

---

## User Scenarios & Acceptance Criteria

### User Scenario 1: Creating a Custom Skill
**Given** an authenticated user with `owner` or `admin` role on the `Capabilities → Skills` page,  
**When** the user clicks the "+ New Skill" button,  
**Then** a creation modal opens requesting:
  - Skill ID / Slug (unique identifier)
  - Display Name
  - Description (optional)
  - Category (optional free-text with autocomplete from existing categories)
  - Tool Allowlist (interactive checkbox list sourced from available `business-os` daemon tools)
  - Guidance Prompt Fragment (markdown system prompt instructions for agents equipping this skill)  
**And** submitting valid inputs persists the custom skill to `daemon_skills` in Supabase with `is_active: true` and triggers a best-effort `POST /agents/reload` daemon sync, immediately updating the skills catalog view.

### User Scenario 2: Editing a Custom Skill
**Given** an existing custom skill displayed in the `Capabilities → Skills` catalog,  
**When** an `owner` or `admin` user selects the skill to edit,  
**Then** an edit modal opens populated with current values, allowing modifications to Name, Description, Category, Tool Allowlist, and Prompt Fragment.  
**And** saving updates the `daemon_skills` record (and `updated_at` timestamp), triggers daemon reload, and updates equipped agents on their next prompt assembly.

### User Scenario 3: Disabling/Deleting a Custom Skill
**Given** a custom skill in the catalog,  
**When** an `owner` or `admin` user chooses to disable or delete the skill,  
**Then**:
  - Soft disable (`DELETE /api/settings/skills/[id]`) marks `is_active: false`.
  - If the skill is currently equipped by one or more active agents (derived from `usedByAgents`), a warning dialog displays: *"N agent(s) currently use this skill — disabling it will break their next reload unless removed from their skills list first."*
  - Hard delete (`DELETE /api/settings/skills/[id]?hard=true`) is strictly prohibited if `usedByAgents` is non-empty.

### User Scenario 4: Role Permission & Shipped Skill Boundaries
**Given** a user with the `member` role viewing `Capabilities → Skills`,  
**Then** all create, edit, and disable UI affordances are hidden, and direct API invocations return `403 Forbidden`.  
**Given** any user viewing shipped (file-based) skills (`source: 'shipped'`),  
**Then** shipped skills remain read-only without edit or disable buttons, badged clearly as `shipped`.

---

## Functional Requirements

### 1. API Endpoints (`/api/settings/skills`)
- **`GET /api/settings/skills`**:
  - Gated by `isOwnerOrAdmin()`.
  - Returns array of custom skill records from `daemon_skills`.
- **`POST /api/settings/skills`**:
  - Gated by `isOwnerOrAdmin()`.
  - Validates payload using Zod (id slug format, non-empty name, tools array checked against daemon `fetchToolAllowlist()`).
  - Inserts record into `daemon_skills`.
  - Triggers `forwardToDaemon('/agents/reload', { method: 'POST' })`.
- **`GET /api/settings/skills/[id]`**:
  - Gated by `isOwnerOrAdmin()`.
  - Returns single custom skill record.
- **`PATCH /api/settings/skills/[id]`**:
  - Gated by `isOwnerOrAdmin()`.
  - Updates skill attributes in `daemon_skills`.
  - Triggers `forwardToDaemon('/agents/reload', { method: 'POST' })`.
- **`DELETE /api/settings/skills/[id]`**:
  - Gated by `isOwnerOrAdmin()`.
  - By default performs soft-disable (`is_active = false`).
  - Accepts `?hard=true` for permanent row deletion, rejected with `400 Bad Request` if `usedByAgents` count > 0.
  - Triggers `forwardToDaemon('/agents/reload', { method: 'POST' })`.

### 2. Frontend State & Components
- **`useSkillsFleet` Hook**:
  - Encapsulates browser fetch calls to `/api/settings/skills` using authenticated session tokens.
  - Provides state methods: `skills`, `tools`, `createSkill`, `updateSkill`, `disableSkill`, `refresh`.
- **`NewSkillForm` & `SkillEditModal`**:
  - Provides intuitive form layout with error validation.
  - Includes a searchable/grouped checkbox grid for tools selection sourced from daemon capabilities.
  - Free-text category input with auto-suggestions from existing catalog categories.
- **`SkillsTab` Integration**:
  - Renders "+ New Skill" action button for `owner`/`admin` roles.
  - Replaces read-only modal with editable modal for `custom` skills while preserving read-only view for `shipped` skills.
  - Removes deprecated `readOnlyNote` banner.

### 3. Internationalization (i18n) & Documentation
- Add bilingual Spanish (`es`) and English (`en`) dictionary keys under `capabilities.skills.*` for form fields, placeholders, warnings, and button labels.
- Update `docs/CAPABILITIES.md` to reflect `Capabilities → Skills` full CRUD capabilities.

---

## Key Entities & Data Schemas

### Custom Skill Entity (`daemon_skills`)
```json
{
  "id": "custom-skill-slug",
  "name": "Custom Skill Name",
  "description": "Optional description of what this skill enables",
  "category": "finance",
  "tools": ["query_finances", "add_movement"],
  "prompt": "Detailed instructions appended to agent persona when equipped.",
  "is_active": true,
  "created_by": "owner@example.com",
  "created_at": "2026-08-09T10:00:00Z",
  "updated_at": "2026-08-09T10:00:00Z"
}
```

---

## Success Criteria

1. **Self-Service Execution**: An owner/admin user can create a custom skill via UI, assign tools, write guidance prompt, and equip it on an agent in under 2 minutes without writing files or restarting processes.
2. **Security & Role Gating**: 100% of non-owner/non-admin write attempts (`POST`, `PATCH`, `DELETE`) are blocked with HTTP `403`.
3. **Data Integrity**: Equipped skill edits take immediate effect on daemon agent reloads, and hard deletion of used skills is strictly prevented.
4. **Code Quality**: Pass `npm run typecheck`, `npm run i18n:lint`, `npm run build`, and unit test suite with 0 errors.
