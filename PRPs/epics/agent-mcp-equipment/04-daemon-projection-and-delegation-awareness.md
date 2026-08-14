# PRP 04 — Daemon: per-agent projection and delegation awareness

> **Status:** Not started.
> **Epic:** [`agent-mcp-equipment`](README.md). Implements decisions 2, 3.
> **Depends on:** PRP 01. Independent of PRPs 02/03 (schema is the contract).

## Why

Two halves of the owner's request live here.

**Per-agent projection.** Everything upstream can record a narrowed grant, and
the daemon would still mount the full connection. Three call sites flat-map
`connection.allowedTools` with no per-agent narrowing:

- `daemon/src/agent/registry.ts:73` — `computeEffectiveAllowedTools()`
- `daemon/src/agent/remote-mcp.ts:78` — `remoteServersForAgent()`
- `daemon/src/agent/remote-mcp.ts:130` — `remoteToolIndex()`

**Delegation awareness.** Decision 3: the default agent does not inherit
equipment, but must know who holds what.

## What ships

### 1. Carry the grant through the bearer channel

`GET /api/openclaw/mcp-connections` returns connections, not agents — the grant
lives on `agent_fleet_config` and reaches the daemon through
`GET /api/openclaw/agents-config`. Add `mcpToolGrants` to that payload's agent
shape and to its zod schema in `daemon/src/agent/agents-config.ts`.

**Check the `.select()` list.** This repo has hit "new column omitted from the
select list" twice (`mode`, then nearly `blueprint_ids`) and `daemon/README.md`
documents it. `mcp_tool_grants` is the third candidate.

### 2. Narrow at all three call sites

Route every one through PRP 01's `effectiveToolsForAgent`. Do not reimplement
the intersection in the daemon — there must be exactly one implementation of
decision 2. The daemon cannot import from `src/lib` directly, so either:

- publish the helper as a tiny shared module both sides import, or
- duplicate it **with a test that asserts both copies agree** on a shared
  fixture table.

Pick one and say which in the status block. Silent divergence between the app's
idea of an agent's tools and the daemon's is the worst outcome available here.

`remote-mcp.ts`'s existing independent `restricted` filter stays. Its comment
says being unmounted is a property that function holds on its own rather than
trusting an upstream check — that reasoning is unchanged by this PRP.

### 3. Delegation awareness for the default agent

The default agent's turn context gains a compact roster: for each *other* active
agent, its id, display name, and the connections it holds — **display names
only, never tool lists, never endpoints**. A roster line reads like
`finance — Stripe, Dapta`.

Constraints:
- Default agent only. Every other agent's context is unchanged; this is not a
  fleet-wide broadcast of who can do what.
- Rebuilt per turn from the registry, never cached to disk.
- Skips agents the current requester's role cannot see, reusing
  `src/lib/agent-access.ts`'s existing rules. A `member` chatting with the
  default agent must not learn that an owner-only agent exists.
- Bounded: if the fleet is large, cap the roster and say it is truncated rather
  than growing the system prompt without limit.

This is awareness, not capability. It must not add `delegate_to_agent` to an
agent that does not already have `canDelegateTo` — `registry.ts:81` treats that
axis as always-opt-in and this PRP does not change it. If the default agent has
no delegation grant, the roster still helps it tell the human *who* to ask.

## Files

- `daemon/src/agent/agents-config.ts` — schema + fetch
- `daemon/src/agent/registry.ts` — narrowing + roster construction
- `daemon/src/agent/remote-mcp.ts` — both call sites
- `daemon/src/agent/engine.ts` — roster into the turn context
- `daemon/test/remote-mcp.test.ts`, `daemon/test/engine-remote-permission.test.ts`

## Acceptance

- An agent granted 2 of a connection's 10 tools mounts exactly 2, and
  `remoteToolIndex` indexes exactly those 2 — so the rate limiter and run log
  see the same set.
- An agent with no `mcpToolGrants` entry still mounts all 10 (absent means all).
- Narrowing the workspace list to 1 tool reduces the 2-tool agent to 1 with no
  agent-side edit and no daemon restart.
- The default agent's context names a teammate's connections; a `member`-role
  turn does not see an owner-only agent in that roster.
- The app-side and daemon-side intersections agree on a shared fixture table.
- `npm run test -w daemon` clean.

## Cannot verify here

A real model turn needs `ANTHROPIC_API_KEY`, absent in this environment (the
daemon logs this at boot). Verification is via the daemon's own test suite and
standalone scripts exercising the real guard logic — the same approach the
multi-agent epic used for the same reason.
