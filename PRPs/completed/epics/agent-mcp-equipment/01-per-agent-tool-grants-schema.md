# PRP 01 — Per-agent tool grants: schema and intersection

> **Status:** Not started.
> **Epic:** [`agent-mcp-equipment`](README.md). Implements decisions 1, 2, 6.
> **Depends on:** `dapta-mcp-integration` PRP 06 (merged, PR #98).
> **Blocks:** PRPs 02, 03, 04.

## Why

`agent_fleet_config.mcp_connection_ids text[]` records *that* an agent holds a
connection, never *which tools*. `daemon/src/agent/remote-mcp.ts:78` therefore
mounts the connection's entire `allowed_tools` for every granted agent. Two
agents cannot hold one connection with different powers, which is the whole
point of the owner's request.

## What ships

### 1. The column

`agent_fleet_config.mcp_tool_grants jsonb` — nullable, no backfill, same
carry-over idiom as `agent_fleet_config.mode` and `blueprint_ids`:

```jsonc
{
  "dapta":  ["LIST_AGENTS", "GET_CALL_DETAIL"],
  "stripe": ["STRIPE_LIST_CHARGES"]
}
```

**Absent key ⇒ every tool** — an agent with `mcp_connection_ids: ['dapta']` and
no `mcp_tool_grants.dapta` keeps today's behaviour exactly. This is what makes
the migration a no-op for the fleet running right now, and it must stay true:
existing rows are not rewritten by this PRP.

`mcp_connection_ids` stays the source of truth for *whether* an agent holds a
connection. `mcp_tool_grants` only ever narrows. A key present in
`mcp_tool_grants` but absent from `mcp_connection_ids` grants nothing — write a
test for exactly that, it is the shape a partial UI save would produce.

### 2. Intersection helper (pure, testable)

New `src/lib/mcp-connections/effective-tools.ts` — **no `server-only` import,
transitively either.** This epic's PRPs are unit-tested, and this repo has been
bitten five times by a pure module becoming untestable through an import chain
(`dapta-mcp-integration` PRPs 05 and 06 both record it).

```ts
export function effectiveToolsForAgent(
  connectionAllowedTools: readonly string[],
  toolPolicyMap: Readonly<Record<string, ToolPolicy>>,
  agentGrant: readonly string[] | undefined,
): string[]
```

Rules, in order:
1. Start from `connectionAllowedTools` — the workspace ceiling (decision 2).
2. Drop anything whose policy is `restricted`, matching the existing
   independent filter in `remote-mcp.ts:81`. Do not assume upstream did it.
3. If `agentGrant` is `undefined`, return the result — absent means all.
4. Otherwise intersect with `agentGrant`.

Tests must cover: absent grant, empty-array grant (**grants nothing** — this is
distinct from `undefined` and the distinction is the whole API), a grant naming
a tool the workspace has since removed, and a grant naming a `restricted` tool.

### 3. The RPC

`equip_agent_mcp_connection` (PRP 06) currently takes no tool list. Extend it
with `p_tool_grant text[] default null`:

- `null` ⇒ write no `mcp_tool_grants` key (absent means all — preserves every
  existing caller's behaviour without touching them).
- non-null ⇒ set `mcp_tool_grants[p_slug]` to the normalized, deduped,
  sorted array.

Keep the existing `definition_version` bump and its comment verbatim. It is
what makes this RPC and `activate_mcp_connection` lock against each other, and
the comment explains a real bug it prevents.

New in this RPC: reject any element of `p_tool_grant` that is not in the
connection's current `allowed_tools`, with `raise exception 'tool_not_enabled'`.
A grant naming a tool the workspace never enabled is a caller bug, not a
narrowing, and it should fail loudly at write time even though decision 2 would
make it harmless at read time.

### 4. The stale-entry decision (do not leave this implicit)

The epic README flags this as a risk. **Resolve it as: keep the stale entry.**

When the workspace narrows a connection, `mcp_tool_grants` is *not* rewritten.
The entry stays as recorded owner intent, and decision 2's intersection makes it
inert at runtime. Re-enabling that tool workspace-wide therefore re-arms every
agent that still lists it.

This is the correct trade — the alternative (prune on write) silently destroys
the owner's stated intent on an unrelated workspace edit, and there is no undo.
But it **must** be surfaced: PRP 03's UI shows a grant entry that is currently
inert as visibly inert ("not enabled workspace-wide"), so re-arming is never a
surprise. Write that requirement into PRP 03's acceptance, not just here.

## Files

- `supabase/migrations/2026081600000_agent_mcp_tool_grants.sql` (new) — column +
  RPC replacement, one transaction, idempotent (`if not exists`, `create or
  replace`).
- `src/lib/mcp-connections/effective-tools.ts` (new) + `.test.ts`.
- `src/lib/mcp-connections/types.ts` — add `mcpToolGrants` to the agent-facing
  types that need it. Check every `.select()` list that reads
  `agent_fleet_config` before declaring done: this repo has hit the
  "new column omitted from the select list" bug twice (`mode`, then nearly
  `blueprint_ids` — `daemon/README.md` documents it).

## Acceptance

- Migration applies cleanly to a project already carrying PRP 06's RPC.
- An agent with no `mcp_tool_grants` row behaves identically to before —
  verified by running the existing daemon remote-MCP suite unchanged.
- `effectiveToolsForAgent` unit tests cover all four cases above.
- `tool_not_enabled` fires for a grant naming an unknown tool.
- Concurrent `activate_mcp_connection` and `equip_agent_mcp_connection` still
  produce `definition_conflict` rather than data loss.

## Cannot verify here

No Supabase project is reachable from this environment — the standing gap every
migration-bearing PRP in this repo records. The migration is verified by
reading, by `supabase db lint` if available, and by the RPC's own unit-level
callers; a real round-trip needs the owner.
