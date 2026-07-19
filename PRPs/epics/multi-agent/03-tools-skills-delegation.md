# PRP 03 — Per-agent tools, skills, and agent→agent delegation

> **Status: ✅ Done (2026-07-19).** All 5 design decisions shipped. Notable
> as-built details:
> - `registry-core.ts` gained a `resolvedToolIds` field (agent `tools` ∪
>   equipped skills' tools, bare ids, unqualified) computed at parse time;
>   `registry.ts` (which can safely import `tools/index.ts` — the core can't,
>   without breaking `registry.test.ts`'s no-`OPENCLAW_GATEWAY_TOKEN`
>   guarantee, since `tools/index.ts` → `mc/client.ts` → `config.js`) does the
>   final ceiling-intersection + MCP-qualification into a concrete
>   `effectiveAllowedTools: string[]`, always materialized (never left as the
>   "undefined = everything" sentinel past that point) — `engine.ts` just uses
>   it directly, no branching needed.
> - Two circular-import traps, both solved with a dynamic `import()` inside
>   the consuming function body: `tools/delegate.ts` needs `engine.ts`'s
>   `runTurn` (engine → tools/index → tools/delegate would otherwise cycle
>   back), and it also needs `registry.ts` for the same reason (registry.ts
>   itself imports tools/index.ts for the allowlist ceiling).
> - Delegation depth/cycle tracking uses `AsyncLocalStorage`
>   (`delegation-context.ts`), not a parameter threaded through `TurnParams` —
>   the SDK's `tool()` handler gets no per-turn context, and the daemon runs
>   concurrent turns, so a module-level counter would corrupt across them.
> - `daemon/skills/finance-analyst/` ships committed (unlike `agents.json`/
>   `crons.json`, which are per-deployment `cp`'d config) — skills are product
>   code, not deployment config.
> - Run-bus attribution (`delegatedBy`) is sent by the daemon and accepted by
>   the app's `openClawEventSchema`, but persisting/showing the delegation
>   tree in `/ops` is explicitly **not** part of this PRP (it's daemon-only;
>   no app files are in this PRP's own file list) — flagged as follow-up, not
>   silently dropped.
>
> Verified: `registry.test.ts` (8→13 tests) + new `skills.test.ts` (5 tests),
> all passing; live-verified via a standalone script (no `ANTHROPIC_API_KEY`
> in this environment to run a real turn) — effective tool sets per agent,
> the structural ceiling rejecting a simulated `tools: ["Bash"]` smuggle
> attempt, all three delegation guards, and the composed persona including
> the equipped skill's guidance. See `daemon/README.md`'s "Tool scoping,
> skills, delegation" section for the full as-built picture.

## Goal

Give each agent a **scoped** toolset (not every agent can touch every module),
introduce reusable **skills** (a named bundle of prompt + tools an agent can
"equip"), and let one agent **delegate** a subtask to another agent.

## Context (verified)

- All tools live in one in-process MCP server today, with a flat allowlist applied
  to every turn: `allowedTools: [...BUSINESS_OS_TOOL_NAMES, 'WebSearch','WebFetch',
  'Read','TodoWrite']`, `disallowedTools` gated by `ALLOW_CODING_TOOLS`
  (`daemon/src/agent/engine.ts:150-153`, `daemon/src/agent/tools/index.ts`).
- `BUSINESS_OS_TOOL_NAMES` are fully-qualified `mcp__business-os__<tool>` strings
  (`tools/index.ts:28-33`) — the SDK's `allowedTools` is the scoping lever.
- The Agent SDK supports per-query `allowedTools`/`disallowedTools`, so scoping is
  a **filter**, not a server split. No need to spin up N MCP servers.

## Files to create / modify

```
daemon/skills/                        # skill bundles, one folder each
daemon/skills/finance-analyst/SKILL.md      # persona fragment + guidance
daemon/skills/finance-analyst/skill.json    # { name, tools:[...], mcpServers?:[...] }
daemon/src/agent/skills.ts            # load + validate skills; resolve names → {promptFragment, tools}
daemon/src/agent/registry.ts          # agents gain resolved tools = base ∪ per-skill tools, ∩ allowlist
daemon/src/agent/engine.ts            # per-agent allowedTools/disallowedTools; compose skill fragments into prompt
daemon/src/agent/tools/delegate.ts    # delegate_to_agent tool (ephemeral sub-turn)
daemon/src/agent/tools/index.ts       # register delegate tool; export the base tool catalog
daemon/test/skills.test.ts            # golden: skill resolves to expected tool set + fragment
```

## Design decisions

1. **Per-agent tool scoping**: an agent's effective `allowedTools` =
   (`agent.tools` ∪ each equipped skill's `tools`), intersected with the daemon's
   global allowlist (never widen past what the daemon permits). Absent `tools` ⇒
   today's full business-os set (backward compatible). Example: a "member
   assistant" gets `['query_tasks','query_events','query_finances','notify_owner',
   'WebSearch','Read']` — read + ask, no `add_movement`/`create_task`.
2. **Skills** = composable capability packs under `daemon/skills/<name>/`:
   - `SKILL.md` — a prompt fragment appended to the agent's system prompt when
     equipped (how/when to use the skill).
   - `skill.json` — `{ name, description, tools: string[], mcpServers?: string[] }`.
   An agent lists `skills: ["finance-analyst"]`; the registry merges the fragment
   into the prompt and the tools into the allowlist. Skills are the reuse unit
   across agents (and mirror how the app/Claude Code think about skills), so a
   capability is authored once and equipped by many agents.
3. **Destructive tools stay gated**: `Bash/Edit/Write` remain disallowed unless
   `ALLOW_CODING_TOOLS`; per-agent scoping can only **subtract** from what the
   daemon allows, never add these back.
4. **Delegation** (`delegate_to_agent`): a tool `{ agentId, task, context? }` that
   runs an **ephemeral** turn (`ephemeral:true`, no session persistence) on the
   named agent via `runTurn`, and returns its final text to the caller. Guards:
   - Only agents the caller is allowed to delegate to (per-agent
     `canDelegateTo?: string[]`; default: none — delegation is opt-in).
   - Depth limit (max 2 hops) + cycle guard to prevent runaway fan-out.
   - The sub-turn's tool scope is the **callee's** scope, not the caller's — an
     agent can't escalate by delegating to a more-privileged agent unless
     `canDelegateTo` explicitly permits it (author's responsibility; documented).
5. **Cost/observability**: delegated sub-turns emit their own run-bus events tagged
   with both `agentId` (callee) and a `delegatedBy` field, so `/ops` and the brain's
   Acciones room show the full tree with per-agent cost.

## Acceptance criteria

- An agent with a restricted `tools` list is **refused** (tool not available) when
  it tries an out-of-scope action (e.g. member assistant attempting `add_movement`),
  and the model naturally falls back to asking/answering.
- Equipping the `finance-analyst` skill adds its tools **and** its SKILL.md guidance
  to that agent's prompt; a non-equipped agent has neither.
- `delegate_to_agent` from agent A to agent B runs B's persona+tools and returns
  B's answer to A; `/ops` shows two runs linked by `delegatedBy`.
- Delegation to an agent not in `canDelegateTo` is rejected with a clear tool error.
- A→B→A style cycles and >2 hops are blocked.
- `ALLOW_CODING_TOOLS=false` ⇒ no agent, via any skill, gets `Bash/Edit/Write`.

## Verification

```bash
npm run typecheck -w daemon && npm test -w daemon   # skills.test.ts green
# member assistant refuses a write:
curl -N -H "Authorization: Bearer $TOK" -H 'content-type: application/json' \
  -d '{"message":"registra un gasto de 500","chatSessionId":"c9","agentId":"assistant"}' \
  http://localhost:3099/chat/stream   # → asks/answers, never calls add_movement
```
