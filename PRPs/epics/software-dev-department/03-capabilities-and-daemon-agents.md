# PRP 03: Daemon Agent Fleet, Skill Modules & MCP Tool Bindings

> **Epic:** Software Development Department (`software-dev`)  
> **Status:** Proposed Blueprint  
> **Target Release:** Business OS v2.4  
> **Dependencies:** PRP 01 & PRP 02

---

## Goal

Extend the `daemon/` backend server to support the Software Development
department by registering specialized software engineering agents **in the
`agent_fleet_config` Supabase table**, authoring daemon skill modules in
`daemon/skills/software-dev/`, and binding GitHub/CloudRun MCP tools to
software dev agent roles.

> **⚠️ Corrected 2026-08-05 — `daemon/agents.json` is not the fleet.** This PRP
> was written against an architecture superseded by the completed
> `PRPs/completed/13-agent-fleet-supabase-config.md`. Since that PRP, the fleet's
> source of truth is the **`agent_fleet_config` Supabase table**, edited from
> Capabilities → Agents; `daemon/agents.json` is a **legacy fallback the daemon
> reads only when the app is unreachable** (`daemon/README.md`, "Agent fleet").
> `AGENTS.md` carried this same stale claim until the `autonomy-family-mode`
> epic corrected it.
>
> The practical consequences for this PRP:
> - **Agents are per-installation data, not repo content.** Committing three
>   new agents to a JSON file in this repo would put them in the *fallback*,
>   where a healthy installation never reads them. They must be created as
>   `agent_fleet_config` rows — either through the Settings UI, or as a
>   seed/migration if this epic wants them to exist out of the box.
> - **`agent_fleet_config.mode` applies.** Per `autonomy-family-mode` PRP 06,
>   a NULL `mode` means "every mode." Software-dev agents belong to the
>   business catalog — decide deliberately whether they carry
>   `mode: 'business'` (invisible in family mode) or NULL, and say why.
> - **Tool binding is allowlist-gated.** `tools` entries are validated against
>   the daemon's live allowlist (`unknownTools()`, `DAEMON_ALLOWLIST_IDS` in
>   `daemon/src/agent/tools/index.ts`). Any new `github`/`cloudrun` MCP tool
>   must be registered daemon-side **first**, or the agent write is rejected
>   at the API with `tools desconocidas`.
> - The skill modules under `daemon/skills/software-dev/` **are** real repo
>   content and this section stands unchanged — that half of the PRP was
>   always correct.

---

## Technical Specifications

### 1. Agent Personas (`daemon/agents.json`)

Add 3 software dev agent roles with strict tool and skill scoping:

```json
[
  {
    "id": "dev-lead",
    "name": "Alex (Lead Dev & Architect)",
    "description": "Líder técnico y arquitecto de software — evalúa requisitos, diseña ADRs, delega tareas de código y realiza revisiones de PRs.",
    "systemPromptFile": "./agents/dev-lead.md",
    "model": "claude-opus-4-8",
    "effort": "high",
    "default": false,
    "tools": [
      "query_tasks",
      "create_task",
      "update_task",
      "log_activity",
      "create_project"
    ],
    "skills": [
      "schema-architect",
      "code-reviewer",
      "ci-cd-architect"
    ],
    "canDelegateTo": [
      "code-agent",
      "qa-agent"
    ]
  },
  {
    "id": "code-agent",
    "name": "Dev (Code Builder)",
    "description": "Agente constructor de código — implementa features, escribe migraciones SQL, crea componentes UI y ejecuta pruebas unitarias.",
    "systemPromptFile": "./agents/code-agent.md",
    "model": "claude-sonnet-5",
    "effort": "high",
    "default": false,
    "tools": [
      "query_tasks",
      "update_task"
    ],
    "skills": [
      "feature-builder",
      "ui-component-engineer",
      "db-migrator",
      "api-contract-builder"
    ],
    "canDelegateTo": []
  },
  {
    "id": "qa-agent",
    "name": "Sentinel QA",
    "description": "Agente de calidad y seguridad — ejecuta pruebas E2E, escanea dependencias, valida RLS y monitorea errores de runtime.",
    "systemPromptFile": "./agents/qa-agent.md",
    "model": "claude-sonnet-5",
    "effort": "medium",
    "default": false,
    "tools": [
      "query_tasks",
      "notify_owner"
    ],
    "skills": [
      "test-automator",
      "vulnerability-scanner",
      "runtime-sentinel"
    ],
    "canDelegateTo": []
  }
]
```

---

### 2. Daemon Skill Modules (`daemon/skills/software-dev/`)

Create directory `daemon/skills/software-dev/` containing:
- `skill.json`: Metadata linking skills to MCP tools (`github`, `cloudrun`, `firebase-mcp-server`).
- `SKILL.md`: Detailed system prompts for code formatting, commit message conventions (Conventional Commits), branch naming, and unit test execution rules.

Example `SKILL.md`:
```markdown
---
name: feature-builder
description: Writes typed TypeScript code, Next.js components, and Supabase API endpoints following repo conventions.
---

# Feature Builder Guidelines
1. Always run `npm run typecheck` after editing TS files.
2. Follow feature-folder architecture (`src/features/<feature>/components`).
3. Never use `any` types unless existing surrounding code dictates it.
4. Ensure all user-facing UI text uses `useTranslations()` / `next-intl`.
```

---

### 3. MCP Tool Binding & Security Scoping

Configure MCP server permission maps in `daemon/`:
- **GitHub MCP**: `create_or_update_file`, `create_pull_request`, `search_code`, `get_file_contents`, `list_commits`.
- **Cloud Run MCP**: `list_services`, `deploy_container_image`, `get_service_log`.
- **Supabase/Firebase MCP**: `firebase_get_security_rules`, schema migration verification tools.

---

## Verification Plan

### Automated Tests
```bash
npm run dev -w daemon
```
Verify daemon starts cleanly and logs: `Registered 3 new software-dev agents (dev-lead, code-agent, qa-agent)`.

### Manual Verification
1. Send chat prompt: `"/agent dev-lead Diseña la arquitectura para el módulo de webhooks"`
2. Verify `dev-lead` receives turn, generates specification, creates task under `software-dev` project, and delegates subtasks to `code-agent`.
