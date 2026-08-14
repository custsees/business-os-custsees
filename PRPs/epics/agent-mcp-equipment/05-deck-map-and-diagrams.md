# PRP 05 — Deck map and diagrams

> **Status:** Not started.
> **Epic:** [`agent-mcp-equipment`](README.md). Implements decision 7.
> **Depends on:** PRP 02 (read model). Independent of PRPs 03/04.

## Why

`DeckInventory.mcpConnections` already exists and `/api/deck/overview` already
populates it — both added by `dapta-mcp-integration` PRP 06. But
`buildAgentsGraph()` (`src/features/deck/lib/graph-model.ts:62`) emits only
`agent`, `skill`, `action`, and `hub` nodes. **Nothing renders it.** The Deck map
is one hop from answering "who can do what" and currently does not.

That gap is pre-existing, not introduced by this epic — but this epic is what
makes it worth closing, because per-agent grants are the first time the answer
differs between two agents holding the same connection.

## What ships

### 1. `connection` node kind

Extend `buildAgentsGraph` with a fourth real kind. One node per **active**
connection, colour-keyed by provider, radius reflecting how many agents hold it.

Reuse the existing `dimmed` convention (`graph-model.test.ts:39` already asserts
it for stale actions) for a connection no agent holds — visible, clearly inert.

### 2. Agent→connection edges labelled with effective tool count

Decision 7: the label is the **effective** count from PRP 01's intersection, not
the workspace count and not the raw grant length. A map that says an agent has
10 tools when a workspace revoke left it 3 is worse than no map.

For an agent with no narrowing (`grantedTools: undefined`), the label is the
full workspace count — correct, because that is genuinely what it can call.

### 3. Not tool-level nodes

Explicitly out of scope. With ~100 curated Composio apps plus Dapta, tool-level
nodes would swamp a graph already carrying agents, skills, actions, projects,
and tasks. Drill-down is the agent's own detail view (PRP 03's picker), which
already lists tools with policy badges.

### 4. `mapNodeHref`

A connection node links to `/capabilities?tab=mcp` with the deep-link params
`DaptaCard.tsx` established in PRP 06 (`provider=`, `configure=`, `pack=`,
`agent=`, `return=`) where the provider supports them, and to the plain tab
otherwise. Do not invent a second deep-link vocabulary.

## Files

- `src/features/deck/lib/graph-model.ts` + `graph-model.test.ts`
- `src/features/deck/components/map/MapView.tsx` — legend entry, filter chip
- `src/features/deck/lib/mock.ts` — mock fleet gains connections so the map is
  developable without a live Supabase. Mark it a mirror, not a source of truth,
  the way `CURATED_MODELS`' mirrors are commented.
- `src/messages/{es,en}.json` — legend and label strings

## Acceptance

- Two agents holding one connection with different subsets render two edges with
  **different** counts.
- A connection no agent holds renders dimmed, not absent.
- Narrowing a connection workspace-wide changes the edge labels on the next load
  with no agent edit.
- Existing `buildAgentsGraph` tests still pass unchanged — this is additive.
- `npm run i18n:lint` clean (legend strings are user-visible).

## Cannot verify here

The rendered graph (force layout, both themes, mobile width) needs a browser,
absent here — the same gap every map-bearing PRP in this repo has recorded since
the first autonomy-map epic. Verification is via `graph-model` unit tests on the
pure builder, which is why the builder is pure.
