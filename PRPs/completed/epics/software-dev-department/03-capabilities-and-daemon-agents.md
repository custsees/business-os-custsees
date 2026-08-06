# PRP 03: Daemon Agent Fleet, Skill Modules & MCP Tool Bindings

> **Epic:** Software Development Department (`software-dev`)  
> **Status:** ✅ Implemented (2026-08-06), rescoped — no MCP tool bindings, no new daemon skill packs; see below
> **Target Release:** Business OS v2.4  
> **Dependencies:** PRP 01 & PRP 02

---

## ✅ Implementation status (2026-08-06)

Shipped after the epic's second revision pass (README) found the daemon
registers exactly one MCP server (`business-os`) and has no GitHub/Cloud
Run/Firebase integration to bind agents to — so §3 "MCP Tool Binding" below
did not ship, on purpose, not because it was forgotten.

**3 real `agent_fleet_config` rows**, seeded via migration
(`20260806010000_software_dev_agent_fleet_seed.sql`), `on conflict (id) do
nothing` — not `daemon/agents.json` (the correction box above, already
right before this pass started). `mode: 'business'` for all three, per the
correction box's own instruction to decide and say why: no family-mode
equivalent exists for this department.

**Tools: the real allowlist only**, `DAEMON_ALLOWLIST_IDS` — task/project
management, `query_jobs`/`update_job_status`/`link_job`/`query_blueprints`
(the autonomy actions), `search_history`/`store_memory`, `notify_owner`
(qa-agent), plus the SDK builtins `Read`/`WebSearch`/`WebFetch` where the
persona genuinely benefits (dev-lead gets research tools; code-agent and
qa-agent get `Read` only). `delegate_to_agent` is opt-in via
`canDelegateTo` (`dev-lead` → `code-agent`/`qa-agent` only) per its own
"never part of the default set" rule. No agent declares `skills` — see
below for why.

**`blueprint_ids` partitions all 12 of the department's blueprints across
the 3 agents with no overlap** (dev-lead: schema-architect, code-reviewer,
ci-cd-architect; code-agent: feature-builder, ui-component-engineer,
db-migrator, api-contract-builder, repo-scaffolder; qa-agent:
test-automator, vulnerability-scanner, runtime-sentinel,
deployment-manager) — the direct payoff of this being seeded content, not
a hire-flow draft: every blueprint in this department reads **filled**
(not planned, not open) in the hiring report the moment this migration
lands. A new test
(`src/features/agents-admin/lib/software-dev-agent-seed.test.ts`) checks
this partition against the real catalog — every id resolves, and the 3
arrays' union is exactly the department's 12 blueprints with no gaps or
duplicates. Migrations bypass the app's own `unknownBlueprints()` API
validation entirely (a raw SQL insert, not a `POST` through the route), so
this test is the only thing that would have caught a typo'd id.

**No new `daemon/skills/software-dev/` packs, despite the correction box
above calling that section "always correct."** None of the 3 seeded agents
declare `skills` — their personas, tools, and `blueprint_ids` are
sufficient on their own, and nothing in this PRP's scope needs a
capability-pack bundle a persona/tool/blueprint combination doesn't already
cover. Writing speculative `SKILL.md` files nothing references would be
scope beyond what's needed, the same restraint this repo's own conventions
ask for elsewhere. Revisit if a real gap surfaces in use — this is a
"didn't build it" decision, not a "couldn't."

**Personas are honest about what these agents can actually do**: file and
track work, research, read existing docs, delegate, store memory — not
write code, run tests, or deploy, since none of those tools exist. Written
in Spanish, matching this app's default-locale convention for persona text
elsewhere in the fleet.

PRP 04 ("cross-app integration") is retired, not shipped separately — see
its own file for the full per-section audit. Every claim in it either
already worked generically (Board/Deck/Chat) or named a real gap that's
unplanned, separate feature work (Brain memory types, finance
auto-categorization, chat slash commands).

Verified: `npm run typecheck`, `npm run test` (2 new tests against the real
catalog), `npm run i18n:lint`, `npm run build`. Not verified: the migration
against a real Supabase project (no project reachable from this
environment — the standing gap every migration-bearing PRP in this repo
has flagged), and a live agent chat turn actually exercising one of these
3 personas.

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
