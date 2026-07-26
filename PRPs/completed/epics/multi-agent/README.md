# Epic — Multi-agent fleet + multi-user access

> **Status: ✅ All 4 PRPs done (2026-07-19).** The daemon supports a declarative
> agent fleet with per-agent persona/model/effort/tools/skills and
> agent→agent delegation; the app opens `/chat` to `member`/`admin` with
> server-enforced per-role agent scoping and per-user conversation isolation.
> See each PRP's own status blockquote for as-built deviations.

Turn the daemon from a **single agent, owner-only** brain into a **fleet of named
agents** that multiple signed-in people (family / company members) can talk to,
each agent with its own persona, model, and scoped tools/skills — while keeping
the product **single-tenant** (one deployment = one household/company, one
Supabase project). This is Model A from the reuse analysis: no per-tenant
isolation, just more users and more agents inside one deployment.

## Why this epic exists

Two product requirements landed together and share the same seams, so they ship
as one epic:

1. **Multiple agents in the daemon** (item 4) — today the daemon runs exactly one
   agent: one `buildSystemPrompt()`, one `businessOsServer` toolset, one global
   `currentModel`/`currentEffort`. We want several addressable agents with
   distinct personas and scoped tools/skills, and the ability for agents to
   **delegate to each other**.
2. **Multiple users asking the agents** (item 2) — today `/chat`, `/conversations`,
   `/segundo-cerebro` and `/finanzas` are **owner-only** (`src/lib/permissions.ts`).
   We want `member`/`admin` users to sign up and chat with a **safe, scoped**
   agent, without exposing owner-only operations.

## Current state (verified ground truth — read before implementing)

| Fact | Location |
|---|---|
| One agent per turn: `runTurn()` builds a single system prompt + single MCP toolset; model/effort come from a **global** override | `daemon/src/agent/engine.ts:131-162` |
| System prompt is a **cached singleton** (`AGENT_NAME` + optional `AGENT_MD`) | `daemon/src/agent/system-prompt.ts:6-27` |
| Config is single-valued: `AGENT_NAME`, `AGENT_MODEL`, `AGENT_EFFORT`, `AGENT_MD` | `daemon/src/config.ts:11-15` |
| All tools live in one in-process MCP server + one flat allowlist | `daemon/src/agent/tools/index.ts` |
| `chatKey = chatSessionId ?? 'mc-web'` (web) \| `tg:<telegramChatId>` — no agent dimension | `daemon/src/http/routes/chat.ts:23-25`, `daemon/src/sessions/store.ts:16` |
| Global model/effort picker (`currentModel`) — one active model daemon-wide | `daemon/src/agent/commands.ts:33-56` |
| Cron jobs **already** carry per-job `model?`/`effort?` — precedent for per-agent overrides | `daemon/src/scheduler/types.ts`, `PRPs/completed/04-cron-scheduler.md` |
| App gates chat/brain/finances to `owner` only | `src/lib/permissions.ts:3-17` |
| `agents`, `conversations`, `chat_sessions`, `chat_messages`, `profiles` tables exist | `supabase/migrations/00000000000000_base_schema.sql` |
| App↔daemon contract | `docs/AGENT-SERVER.md` |

## Fixed decisions (agreed before writing these PRPs)

| Decision | Choice |
|---|---|
| Tenancy | Stays **single-tenant**. No `tenant_id` activation. More users/agents share one deployment. |
| Agent definition | Declarative `daemon/agents.json` (like `crons.json`), zod-validated, hot-reloadable. |
| Persona source | Per-agent `systemPromptFile` (markdown), composed with the shared `SECURITY_PREAMBLE`. `AGENT_MD`/`AGENT_NAME` become the fallback "default agent". |
| Model/effort | Per-agent config; the daemon-global override is demoted to the default agent's default. |
| Tool scoping | Per-agent `tools` + `skills` → a filtered `allowedTools` on the SDK query. The in-process MCP server stays shared; scoping is at the allowlist. |
| Skills | A skill = named bundle of (prompt fragment + toolset [+ MCP server]) under `daemon/skills/<name>/`, referenced by agents. |
| Agent↔agent | An optional `delegate_to_agent` tool runs an ephemeral turn on another agent and returns its text (subagent pattern). |
| Trust boundary | The **app** decides which agent/scope a given user may invoke, server-side. The daemon trusts the app (shared `OPENCLAW_GATEWAY_TOKEN`); it never trusts a client-supplied `agentId` beyond what the app authorized. |
| Backward compat | Zero `agents.json` ⇒ behaves exactly like today (one default agent from env). Every PRP leaves the system runnable. |

## PRPs

| PRP | Package | Depends on | Status |
|---|---|---|---|
| [01-agent-registry.md](01-agent-registry.md) | `agents.json` schema + registry + per-agent system prompt/model/effort; default-agent fallback | — | ✅ Done (2026-07-19) |
| [02-routing-and-sessions.md](02-routing-and-sessions.md) | Route a turn to an agent (web/Telegram/cron); agent-aware session keying; per-agent model override | 01 | ✅ Done (2026-07-19) |
| [03-tools-skills-delegation.md](03-tools-skills-delegation.md) | Per-agent tool scoping, the `skills/` bundle mechanism, and `delegate_to_agent` | 01, 02 | ✅ Done (2026-07-19) |
| [04-multi-user-access.md](04-multi-user-access.md) | Open chat to members, per-user sessions + attribution, role→agent/scope mapping, app agent picker | 01–03 | ✅ Done (2026-07-19) |

Each PRP leaves app (`npm run dev`) + daemon (`npm run dev -w daemon`) runnable and
verifiable per its acceptance section. Do them in order.

## Non-goals

- Multi-**tenant** SaaS (separate epic; needs RLS rewrite + per-tenant secrets).
- A visual agent-builder UI (agents are config files in v1).
- Autonomous multi-agent orchestration graphs — v1 delegation is one-hop, agent-invoked.
