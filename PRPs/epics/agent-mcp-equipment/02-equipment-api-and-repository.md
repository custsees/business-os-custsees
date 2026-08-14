# PRP 02 — Equipment API and repository (provider-neutral)

> **Status:** ✅ Implemented 2026-08-14.
> **Epic:** [`agent-mcp-equipment`](README.md). Implements decisions 1, 2, 4.
> **Depends on:** PRP 01.
> **Blocks:** PRPs 03, 05, 06.

## Ground truth from implementation

This PRP's own text ("Calls PRP 01's RPC per connection") only anticipated
*granting*. Writing the PUT route surfaced a real gap: `equip_agent_mcp_connection`
only ever **adds** a slug to `mcp_connection_ids` — there was no way to fully
un-equip an agent from one connection without `activate_mcp_connection`'s
heavier, whole-connection full-replace (which requires re-specifying every
*other* agent's grant on that connection too, wrong tool for a one-agent
picker). Added `revoke_agent_mcp_connection_grant` (new migration,
`20260817000000_agent_mcp_equipment_revoke.sql`), the direct un-equip inverse
of `equip_agent_mcp_connection`, with the same version-lock discipline.

That forced the PUT wire contract to be more explicit than first written:
`{ connections: [...], revoke: [...] }` rather than one array where absence
implies removal. A "send the full desired state, diff against current rows"
design was considered and rejected — it would make the kept-as-a-delegate
`POST /api/mcp/providers/dapta/equip` (which only ever sends one connection)
silently revoke every *other* connection the agent holds, since those
wouldn't appear in its one-connection body. Explicit `connections`/`revoke`
lists make that failure mode structurally impossible: an omitted slug is
untouched, not implicitly removed.

`getAgentEquipment`'s row→read-model mapping was extracted to a pure sibling
module (`agent-equipment-projection.ts`, no `server-only` import) rather than
living inline in `repository.ts`, continuing the split
`dapta-mcp-integration` PRPs 05/06 established — `repository.ts` is a thin
I/O shell over it.

## Why

PRP 01 makes per-agent tool grants representable. Nothing can read or write them
yet through a provider-neutral surface. Today the only equipment write path is
`POST /api/mcp/providers/dapta/equip` — **Dapta-specific by its route path
alone**, and connection-level. Decision 4 says one code path for Dapta, all ~100
Composio apps, and anything future.

## What ships

### 1. Read model

New `SafeAgentEquipment` in `src/lib/mcp-connections/types.ts`. Same secret
custody as every other read model here: never the MCP URL, never the headers,
never ciphertext, never `provider_metadata`.

```ts
export interface SafeAgentEquipmentConnection {
  slug: string
  provider: string
  displayName: string
  /** Workspace ceiling — what the connection has enabled right now. */
  workspaceTools: string[]
  /** What this agent is granted. undefined ⇒ all of workspaceTools. */
  grantedTools: string[] | undefined
  /** workspaceTools ∩ grantedTools, minus restricted. What actually runs. */
  effectiveTools: string[]
  /** Granted but no longer enabled workspace-wide — PRP 01's kept stale entries. */
  inertTools: string[]
  toolPolicyMap: Record<string, ToolPolicy>
}

export interface SafeAgentEquipment {
  agentId: string
  connections: SafeAgentEquipmentConnection[]
}
```

`inertTools` is what makes PRP 01's "keep the stale entry" decision honest
rather than hidden — PRP 03 renders it, and the epic's own risk section requires
that.

### 2. Routes

Provider-neutral, replacing the Dapta-specific one:

- `GET /api/settings/agents/[id]/equipment` — owner/admin. Returns
  `SafeAgentEquipment` for one agent across **every** active connection, not
  only ones it already holds (the picker needs the full menu).
- `PUT /api/settings/agents/[id]/equipment` — owner/admin. Body:
  `{ connections: Array<{ slug, tools: string[] | null, definitionVersion }>,
  memberExposureAcknowledged?: boolean }`. Calls PRP 01's RPC per connection.

Keep `POST /api/mcp/providers/dapta/equip` working as a thin delegate to the new
path for one release rather than deleting it — `AgentReviewDaptaEquipment.tsx`
calls it today and PRP 03 is what replaces that component. Do **not** leave two
independently-writable equipment paths after PRP 03 lands; `dapta-mcp-integration`
PRP 01 set the precedent ("do not keep two writable activation paths") and it
applies here for the same reason.

### 3. Repository

`src/lib/mcp-connections/repository.ts` — add `getAgentEquipment()` and
`setAgentEquipment()`. Both compose PRP 01's `effectiveToolsForAgent` rather
than recomputing the intersection; there must be exactly one implementation of
decision 2 in the codebase.

### 4. Member exposure

`equip_agent_mcp_connection` already raises `member_exposure_ack_required` when
the target agent is member-visible. The new route must surface that as a
distinct, actionable error (not a generic 500) so PRP 03 can render the existing
acknowledgement checkbox pattern the configuration modal already uses.

## Files

- `src/lib/mcp-connections/types.ts` — the two new interfaces.
- `src/lib/mcp-connections/repository.ts` — `getAgentEquipment`,
  `setAgentEquipment`.
- `src/app/api/settings/agents/[id]/equipment/route.ts` (new) + `.test.ts`.
- `src/app/api/mcp/providers/dapta/equip/route.ts` — becomes a delegate.

## Acceptance

- `GET` returns every active connection, with `grantedTools: undefined` for one
  the agent holds without a narrowing, and a populated `inertTools` for a grant
  whose tool was since disabled workspace-wide.
- `PUT` with a stale `definitionVersion` returns a conflict, not a silent
  overwrite.
- `PUT` against a member-visible agent without the ack returns the specific
  member-exposure error.
- A Composio connection (no packs) and Dapta (packs) both round-trip through the
  same route with no provider branching in the route itself.
- Route tests avoid the `server-only` transitive-import trap — extract any pure
  decision logic to a sibling module, as PRPs 05 and 06 of the previous epic did
  five times.

## Cannot verify here

Live Supabase round-trip (no project reachable). Route tests mock the client, as
every existing route test in this repo does.
