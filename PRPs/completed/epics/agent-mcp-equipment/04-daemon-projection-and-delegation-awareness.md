# PRP 04 — Daemon: per-agent projection and delegation awareness

> **Status:** ✅ Implemented 2026-08-14.
> **Epic:** [`agent-mcp-equipment`](README.md). Implements decisions 2, 3.
> **Depends on:** PRP 01. Independent of PRPs 02/03 (schema is the contract).

## Ground truth from implementation

**Decision 2 (per-agent narrowing) landed as written**: `daemon/src/agent/effective-tools.ts` is a deliberate line-for-line
mirror of the app-side helper (both test files carry the identical
ALLOWED/POLICIES fixture and assertions so a diff between them surfaces any
drift), wired into both `registry.ts`'s `computeEffectiveAllowedTools`
(drives the SDK's own `allowedTools`) and `remote-mcp.ts`'s
`remoteServersForAgent`/`remoteToolIndex` (drives what's actually mounted
and indexed) — the same independent-recompute posture the existing
`restricted`-tool filter already used, now applied consistently. Also
caught the same "new column omitted from the select/map list" bug this
epic's PRP 01 already fixed once: `GET /api/openclaw/agents-config`'s own
`agents.map()` output — a different spot than PRP 01's `agent-fleet-seed.ts`
select list — didn't forward `mcp_tool_grants` to the daemon at all. Fixed.

**Decision 3 (delegation awareness) needed a real design change, not just
implementation.** The written decision said "reuses `src/lib/agent-access.ts`'s
existing rules" — but a repo-wide grep found the daemon has **no concept
of the current requester's role anywhere in its turn-handling path**; role
gating happens entirely app-side before a turn ever reaches the daemon.
Threading a new per-turn role field through the whole chat API contract
just for this hint would have been a materially bigger change than the
roster itself.

Implemented instead: a teammate is listed only if its own `visibleToRoles`
is a **superset** of the default agent's own `visibleToRoles`
(`daemon/src/agent/delegation-roster.ts`). This is a static, per-refresh
property — no per-request data needed — and gives the identical safety
guarantee the decision asked for: whoever can legitimately reach the
default agent right now can, by construction, also see every teammate the
filter allows through. Getting the two `?? []` / `?? [owner, admin, member]`
fallback defaults right required real care and is documented inline: an
*unknown self* visibility must widen the assumed audience (stricter
filter), an *unknown other* visibility must narrow it (never mention an
agent of uncertain sensitivity) — swapping them would invert the safety
property.

That decision also required adding `visibleToRoles` to the daemon's agent
schema/profile for the first time (it never existed there before this PRP)
and to the app's `agents-config` payload — both small, additive changes,
but neither was in this PRP's original file list.

The roster is deliberately appended to `buildSystemPrompt`'s output
*outside* its existing per-agent/locale/capability-fingerprint cache (never
folded into the cached string) — decision 3 says "rebuilt per turn from
the registry," and the persona cache's own header comment already
documents exactly the staleness bug this would reintroduce if the roster
were cached alongside it.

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
