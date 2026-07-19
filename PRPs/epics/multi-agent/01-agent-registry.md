# PRP 01 — Agent registry + per-agent persona/model/effort

> **Status: ✅ Done (2026-07-19).** `daemon/src/agent/registry.ts` (config-wired
> singleton) + `daemon/src/agent/registry-core.ts` (pure parse/validate core,
> split out so `registry.test.ts` doesn't need `OPENCLAW_GATEWAY_TOKEN` set —
> same reason `log.ts` avoids importing `config.js`). `buildSystemPrompt` now
> takes `(agent, locale)` and caches per `${agentId}:${locale}`.
> `GET /agents` ships; the app doesn't proxy it yet (that's the multi-user PRP).
> One deviation worth noting: `engine.ts`'s `runTurn` resolves an agent and
> uses it for the **system prompt only** in this PRP — model/effort still come
> from the (still-global) `/model`/`/effort` override, per this file's own
> acceptance criteria ("verified in PRP 02's routing"); `commands.ts` isn't in
> this PRP's file list for exactly that reason. Verified live: no-file default
> agent, `agents.example.json`'s two agents via `GET /agents`, two differing
> SECURITY_PREAMBLE-containing prompts, and all three fail-fast rejections
> (duplicate ids, zero defaults, two defaults) — see `daemon/README.md`'s
> "Agent fleet" section.

## Goal

Replace the daemon's single hardcoded agent with a **declarative registry** of
named agents. Each agent has its own system prompt (persona), model, and effort.
With no config file present, the daemon behaves exactly as today (one default
agent built from `AGENT_NAME`/`AGENT_MD`).

## Context (verified)

- The system prompt is a **cached singleton** today: `buildSystemPrompt()` returns
  one string for the whole process (`daemon/src/agent/system-prompt.ts:6-27`). It
  composes `Eres ${config.AGENT_NAME}…` + `SECURITY_PREAMBLE` + optional `AGENT_MD`.
- `runTurn()` reads model/effort from `getOverrides()` (global) and calls
  `buildSystemPrompt()` with no argument (`daemon/src/agent/engine.ts:137-146`).
- Config is single-valued (`daemon/src/config.ts:11-15`).
- `crons.json` already proves the "declarative file + zod validation + resolved
  overrides per unit" pattern (`daemon/src/scheduler/config.ts`).

## Files to create / modify

```
daemon/agents.example.json            # documented example fleet (default + one member assistant)
daemon/src/agent/registry.ts          # load + zod-validate agents.json; resolve(id); getDefault(); list()
daemon/src/agent/system-prompt.ts     # buildSystemPrompt(agent) — per-agent, cache keyed by agent id
daemon/src/agent/engine.ts            # TurnParams.agentId; resolve agent → prompt/model/effort
daemon/src/config.ts                  # add AGENTS_CONFIG (default ./agents.json); keep AGENT_* as default-agent fallback
daemon/src/http/routes/models.ts      # GET /agents → [{id,name,description,model,effort,default}]
daemon/test/registry.test.ts          # golden: empty file → 1 default agent; sample file → resolved profiles
```

## Design decisions

1. **Schema** (`agents.json`):
   ```jsonc
   {
     "agents": [
       {
         "id": "operator",                 // immutable key (attribution + session tag)
         "name": "Aria",                   // display name (chat header, push, wake word)
         "description": "Operador principal del negocio",
         "systemPromptFile": "./agents/operator.md", // persona; relative to config dir
         "model": "claude-opus-4-8",       // optional; falls back to AGENT_MODEL
         "effort": "high",                 // optional; falls back to AGENT_EFFORT
         "default": true                   // exactly one; used when no agentId is given
       }
     ]
   }
   ```
   `tools`/`skills` fields are declared here but **consumed in PRP 03** (ignored until then).
2. **Persona composition** stays layered and safety-first: every agent's prompt is
   `Eres ${name}, … Business OS …` + **`SECURITY_PREAMBLE`** (never optional) +
   the agent's `systemPromptFile` body. The preamble is non-negotiable per agent.
3. **Default-agent fallback**: if `agents.json` is missing/empty, synthesize one
   agent `{ id: 'default', name: AGENT_NAME, systemPromptFile: AGENT_MD?, model:
   AGENT_MODEL, effort: AGENT_EFFORT, default: true }`. This preserves today's
   behavior byte-for-byte and keeps every existing deployment working.
4. **Caching**: `buildSystemPrompt` caches per agent id (Map), not a single
   module-level string — the current singleton cache is the only thing to change.
5. **Validation is fail-fast** at boot (like `config.ts`): exactly one `default`,
   unique ids, `systemPromptFile` readable. On error, log every issue and
   `process.exit(1)` — a misconfigured fleet must not boot silently.

## Acceptance criteria

- No `agents.json`: daemon boots, `GET /agents` returns one default agent equal to
  the env-derived persona; a chat turn behaves identically to before this PRP.
- With `agents.example.json` copied to `agents.json` (2 agents): `GET /agents`
  lists both with correct model/effort; the default is flagged.
- Two agents with different `systemPromptFile` produce visibly different personas
  when each is invoked directly (verified in PRP 02's routing; here assert the
  resolved prompt strings differ and both contain `SECURITY_PREAMBLE`).
- Duplicate ids, zero defaults, or two defaults ⇒ daemon exits with a clear error.

## Verification

```bash
cp daemon/agents.example.json daemon/agents.json
npm run typecheck -w daemon && npm test -w daemon         # registry.test.ts green
curl -H "Authorization: Bearer $TOK" http://localhost:3099/agents | jq
```
