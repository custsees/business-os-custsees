# Feature Specification: Chat-Native Creation Tools (`create_skill`, `create_cron`)

**Feature Directory**: `specs/003-chat-native-creation-tools`  
**Created**: 2026-08-09  
**Status**: Draft  

---

## Executive Summary

Currently, non-technical system owners can manage agents, crons, and custom skills via settings UI screens, but AI agents cannot natively create skills or crons during conversational chat sessions. When asked to create automated workflows or reusable skills in chat, agents lack safe, dedicated tools to perform these actions. Furthermore, the `NewCronJobModal` UI form in the web app lacks controls for `agentId` and `telegram` fields, despite the underlying daemon and API supporting them.

This feature equips system operator agents with two narrowly-scoped MCP tools:
1. `create_skill`: Creates a custom skill in `daemon_skills` with automatic in-process daemon system prompt reload.
2. `create_cron`: Creates and immediately schedules an in-process cron job with optional Telegram delivery.

Additionally, `NewCronJobModal` is updated with `agentId` (agent selection dropdown) and `telegram` (toggle) fields to match the full capabilities of the daemon schedule API.

---

## User Scenarios & Acceptance Criteria

### User Scenario 1: Creating a Custom Skill via Chat Conversation
**Given** an authorized user conversing with an operator agent in `/chat`,  
**When** the user asks the agent to create a new reusable skill (e.g., *"Make a skill called 'local-news-scout' that fetches and summarizes local news using WebFetch"*),  
**Then** the agent invokes `create_skill` with slug `local-news-scout`, prompt guidance, and tool allowlist.  
**And** the skill is persisted to `daemon_skills` in Supabase, triggers an in-process daemon registry reload (`registry.reload()`), and responds with a success confirmation.

### User Scenario 2: Creating a Recurring Cron Job via Chat Conversation
**Given** an authorized user conversing with an operator agent in `/chat`,  
**When** the user asks the agent to set up a recurring automated task (e.g., *"Remind me every Monday at 9:00 AM to review financial movements"*),  
**Then** the agent invokes `create_cron` with valid 5-field cron schedule, prompt, target agent ID, and optional Telegram delivery flag.  
**And** the cron job is registered with the in-process scheduler (`scheduler.create()`), persisted to `crons.json`, scheduled immediately without process restart, and confirmed in chat.

### User Scenario 3: Creating a Cron Job with Extended Fields in UI Modal
**Given** an owner or admin user on `Capabilities → Automations`,  
**When** the user opens the `NewCronJobModal` (+ New Cron Job button),  
**Then** the modal includes:
  - Agent dropdown picker populated from available fleet agents (`capabilities.agentIds`).
  - Telegram notification toggle (boolean: broadcast to allowlist).  
**And** submitting valid fields creates a cron job assigned to the selected agent with configured Telegram delivery settings.

### User Scenario 4: Safety & Scoping Controls
**Given** a restricted or member-facing agent persona (e.g., `assistant`),  
**Then** `create_skill` and `create_cron` are excluded from its `effectiveAllowedTools` list.  
**Given** an agent attempt to create a skill or cron with an ID that already exists,  
**Then** the tool returns a clear error (`"Skill/Cron with ID 'X' already exists"`) rather than causing a generic error or overwriting existing definitions.

---

## Functional Requirements

### 1. `create_skill` MCP Tool & App Action Handler
- **Tool Schema**:
  - `id` (slug, regex `/^[a-z0-9-]+$/`)
  - `name` (string)
  - `description` (optional string)
  - `category` (optional string)
  - `tools` (array of string tool IDs, default empty)
  - `prompt` (string guidance instructions)
- **App Action Route (`/api/openclaw/action`)**:
  - Adds `case 'create_skill'` in action dispatch switch.
  - Validates tool list against `fetchToolAllowlist()` / `unknownTools()`.
  - Inserts custom skill into `daemon_skills` table.
- **Daemon Handling**:
  - Tool handler calls app action `/api/openclaw/action`.
  - On HTTP `200` success, dynamically imports `registry` (`const { registry } = await import('../registry.js')`) to prevent circular dependencies and executes `await registry.reload()`.

### 2. `create_cron` MCP Tool
- **Tool Schema**:
  - `id` (slug, regex `/^[a-z0-9-]+$/`)
  - `label` (optional string)
  - `schedule` (5-field cron expression)
  - `prompt` (string)
  - `agentId` (optional string target agent ID)
  - `telegram` (optional boolean, `true` = broadcast to default Telegram allowlist)
  - `silent` (optional boolean)
- **Daemon Execution**:
  - Dynamically imports `scheduler` (`const { scheduler } = await import('../../scheduler/scheduler.js')`).
  - Calls `scheduler.create(...)`.
  - Immediately schedules job if enabled and returns JSON `{ ok: true, id }` or `{ ok: false, error }`.

### 3. `NewCronJobModal` UI Updates
- Adds an Agent Selection `<select>` populated from `capabilities.agentIds`.
- Adds a Telegram Notification `<input type="checkbox">`.
- Submits `agentId` and `telegram` within `CronJobInput` payload to `/api/cron`.

### 4. Tool Registry & Documentation
- Register both tools in `daemon/src/agent/tools/index.ts` under `businessOsServer` and `BUSINESS_OS_TOOL_IDS`.
- Update `AGENTS.md` operating table with entries for `create_skill` and `create_cron`.
- Update `daemon/README.md` tools inventory section.

---

## Key Entities & Schemas

### `create_skill` Action Payload Schema
```json
{
  "action": "create_skill",
  "id": "local-events-scout",
  "name": "Local Events Scout",
  "description": "Scrapes and formats weekend family activities",
  "category": "events",
  "tools": ["query_local_events", "store_local_events"],
  "prompt": "Find upcoming weekend events for families in Guadalajara."
}
```

### `create_cron` Tool Payload Schema
```json
{
  "id": "weekly-events-digest",
  "label": "Weekly Events Digest",
  "schedule": "0 9 * * 5",
  "prompt": "Run local-events-scout and summarize top 5 family events.",
  "agentId": "operator",
  "telegram": true,
  "silent": false
}
```

---

## Success Criteria

1. **Chat Conversational Execution**: System operator agents can create skills and crons directly via chat turns, returning success responses in under 5 seconds.
2. **Immediate In-Process Scheduling**: Created crons are scheduled in-process immediately without requiring daemon restarts or external HTTP reloads.
3. **Circular Import Safety**: `daemon/src/agent/tools/index.js` imports cleanly in unit tests without circular dependency panics.
4. **UI parity**: `NewCronJobModal` allows users to pick agent IDs and Telegram delivery settings.
5. **Code Quality**: Passes `npm run typecheck` (app + daemon), `npm run test`, `npm run i18n:lint`, and production build cleanly.
