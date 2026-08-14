# EPIC: Per-Agent MCP Equipment (`agent-mcp-equipment`)

> **Status:** ✅ Done 2026-08-14 — all six PRPs implemented and verified; see
> each PRP's own status blockquote and "Ground truth from implementation"
> section for what shipped exactly as scoped versus what turned out to need
> real correction along the way (a role-plumbing redesign in PRP 04, three
> separate instances of the recurring "select list missing a new column"
> bug across PRPs 01/04/05, a real correctness bug in the blueprint
> pre-fill caught before it shipped in PRP 03, and a genuine naming
> collision resolved in PRP 06). No live Supabase project or browser was
> reachable from this environment at any point — every migration is
> verified by reading plus the app's own test suite, and every UI-bearing
> PRP's browser click-through (both roles, both locales/themes, mobile
> width, keyboard/focus, a real chat turn exercising per-agent tool
> narrowing) remains unverified, the same standing gap this repo's autonomy/
> capabilities epic family has recorded since the first one.
> **Origin:** Direct owner request (2026-08-14): *"when creating agents we need
> to be able to configure MCP actions available to that agent. right now we are
> able to configure the MCP actions from the MCP configuration in capabilities.
> but when an agent is created or HIRED we should be able to just include an MCP
> and actions that the agent can perform. also the main agent or default agent
> should be aware of this."* Plus: reflect it in the Deck diagrams, the Guide,
> and Autonomy.
> **Prerequisite:** `dapta-mcp-integration` PRPs 01-06, all merged to `main`
> (PR #98 landed 2026-08-14). This epic generalizes that epic's Dapta-only,
> connection-level "Equip this agent" into a provider-neutral, tool-level grant.
> **Branch:** `feat/agent-mcp-equipment`, cut from `main` at `1abcf4b` after
> merging PRs #98, #99, #100.

---

## Goal

An owner creating or hiring an agent picks, in that same screen, **which MCP
connections it gets and which actions from each** — without leaving for
`Capabilities → MCP`, and without granting the agent every tool the workspace
happens to have enabled on that connection.

Two agents may hold the same connection with genuinely different powers: a
`finance` agent with Stripe *reads*, a `billing` agent with Stripe *refunds*.
That is the capability this epic adds and that today's schema cannot express.

The default agent does **not** silently inherit these grants. It is told *which
teammate holds what*, so it can delegate — decision 3 below.

## Ground truth: what actually exists today

Verified by reading the merged code on `main` at `1abcf4b`, not assumed.

### Grants are connection-level and all-or-nothing

- `public.mcp_connections.allowed_tools text[]` — **one workspace-wide list per
  connection**. Set by the configuration modal (`activate_mcp_connection`,
  `supabase/migrations/20260813000000_mcp_provider_core.sql`).
- `public.agent_fleet_config.mcp_connection_ids text[]` — which connections an
  agent holds. **A slug, not a tool list.**
- `daemon/src/agent/remote-mcp.ts:78` — `remoteServersForAgent()` mounts
  `connection.allowedTools` **in full** for every granted agent, filtered only
  by `restricted` policy. There is no per-agent narrowing anywhere in the path.
- `daemon/src/agent/registry.ts:73` — `computeEffectiveAllowedTools()` likewise
  flat-maps every `allowedTools` entry of every granted connection.

**Consequence:** the thing the owner asked for is not currently representable.
This epic's PRP 01 is therefore a schema change, not a UI change.

### Two grant-mutation paths already exist, and they are version-locked

- `activate_mcp_connection(...)` — **full replace** of both the tool list and
  the agent grant set. Used by the configuration modal.
- `equip_agent_mcp_connection(...)` — **add one agent**, added by
  `dapta-mcp-integration` PRP 06 for the hire/review screen
  (`supabase/migrations/20260815000000_mcp_equip_agent_rpc.sql`). It bumps
  `definition_version` *deliberately* even though it never touches
  `allowed_tools`, so the two paths optimistic-lock against each other.

Any new mutation this epic adds must join that same locking discipline. That
comment in the RPC is load-bearing; do not "optimize" the version bump away.

### Agent creation has no MCP surface at all

- `src/features/agents-admin/components/NewAgentForm.tsx` — **zero** MCP
  references (grepped). Creation cannot grant anything today.
- `src/features/agents-admin/components/AgentReviewScreen.tsx` +
  `AgentReviewDaptaEquipment.tsx` — the hire/review screen *does* have an
  equipment card, but it is **Dapta-specific** and grants the whole connection.
- `src/features/agents-admin/components/AgentDetailModal.tsx` — has MCP
  references; the existing post-hoc edit path.

### The Deck already has the data and does not draw it

- `DeckInventory.mcpConnections` exists (`src/features/deck/types/index.ts`,
  added by PRP 06) and `/api/deck/overview` populates it.
- `buildAgentsGraph()` (`src/features/deck/lib/graph-model.ts:62`) emits only
  `agent`, `skill`, `action`, and `hub` nodes. **Nothing renders
  `mcpConnections`.** The map is one hop from being able to answer "who can do
  what," and currently does not.

### Guide and Autonomy hooks already exist

- `src/features/guide/data/concepts.ts` already has `connection` (col 3, row 1)
  and `action` (col 4, row 1) concepts. No concept for a *per-agent grant*.
- `src/features/guide/data/tours.ts` has `connect-an-action`. No equip tour.
- `BlueprintEquipmentSection.tsx` (PRP 06) shows Dapta pack state at
  connection level — the natural place to widen.

## Decisions

Numbered so PRPs can cite them. All eight came from the owner directly on
2026-08-14.

1. **Per-agent tool subsetting is real, and it is new schema.** An agent stores
   its own tool list per connection. Rejected: connection-level-only (cannot
   express the two-agents-one-connection case that motivates the request) and
   preset/pack-only bundles (too coarse for Composio's ~100 apps, which have no
   pack concept — only Dapta does).

2. **Workspace list is always the ceiling; intersection is silent.** Effective
   tools = `connection.allowed_tools ∩ agent.grant[connection]`. If the owner
   narrows a connection workspace-wide, dependent agents quietly lose the
   removed tool at runtime, immediately, with no override and no approval step.
   Rejected: flag-for-review (adds a state where a *revoked* tool is still
   mounted while someone reads a banner) and block-the-narrowing (can deadlock
   an urgent revoke behind agent edits).

3. **The default agent gets delegation awareness, not tools.** It is *not*
   auto-granted every connection. Its context gains a description of which
   agents hold which connections so it can hand off ("ask `finance`, it has
   Stripe"). This keeps the blast radius of a new connection at zero until
   someone deliberately equips an agent, and it matches the existing
   `canDelegateTo` axis, which `registry.ts:81` already treats as always-opt-in
   and never part of the default "everything allowed" set.

4. **Provider-neutral from day one.** Dapta, all ~100 Composio apps, and any
   future direct provider use one code path. The connection core
   (`mcp_connections` / `activate_mcp_connection` / `RuntimeMcpConnection`) is
   already provider-neutral; a Dapta-only second path would have to be unwound
   later. Note this means the UI cannot assume capability packs exist — packs
   are a Dapta concept (`src/lib/mcp-connections/providers/dapta/packs.ts`),
   and Composio has only a flat tool list.

5. **Hire pre-fills from the blueprint mapping; the owner confirms.** Hiring a
   blueprint opens the review screen with `DAPTA_BLUEPRINT_EQUIPMENT`'s mapped
   tools already ticked but **not yet granted** — the grant happens on the
   owner's explicit save. Rejected: auto-grant on hire (a hire would silently
   hand out MCP powers, contradicting this repo's standing operator rule that
   agents may not be granted connections without an owner browser action).

6. **Merge before branching.** PRs #98, #99, #100 were merged to `main` first;
   this epic branches from the result. #98 in particular is a hard dependency —
   its `equip_agent_mcp_connection` RPC and `AgentReviewDaptaEquipment` card are
   what PRPs 01 and 03 extend.

7. **Deck map draws agent→connection edges labelled with tool counts.** Not
   tool-level nodes: `buildAgentsGraph` already carries agents, skills, and
   actions, and ~100 connections × their tools would swamp it. The count on the
   edge is the *effective* (intersected) count from decision 2, so the map never
   claims an agent can do something a workspace revoke already took away.

8. **Guide gets a tour, a concept, and a widened Autonomy section.** New
   `equip-an-agent` tour; new concept-hub node for per-agent equipment
   (distinct from the existing `connection` and `action` concepts); and
   `BlueprintEquipmentSection` widened from Dapta-pack-state to any provider at
   tool level.

### Deliberately declined

- **No new row in `AGENTS.md`'s operator table.** The owner declined this, and
  it is the *consistent* choice: this repo's standing rule is that agents may
  use an already-granted connection but may never create, configure, or grant
  one — including to themselves. Publishing a self-serve grant contract in the
  operator table would invite exactly that. The epic's own state still gets
  documented in `AGENTS.md`'s epic-status section, as every epic here does.

## PRPs

| # | PRP | What it does |
|---|---|---|
| 01 | [`per-agent-tool-grants-schema`](01-per-agent-tool-grants-schema.md) | `agent_fleet_config.mcp_tool_grants jsonb`, intersection semantics, a grant-one-agent-with-tools RPC joining the existing version lock |
| 02 | [`equipment-api-and-repository`](02-equipment-api-and-repository.md) | Provider-neutral read/write API for per-agent equipment; `SafeAgentEquipment` read model |
| 03 | [`create-and-hire-equipment-ui`](03-create-and-hire-equipment-ui.md) | Equipment picker in `NewAgentForm` and a generalized (non-Dapta-only) review-screen card with blueprint pre-fill |
| 04 | [`daemon-projection-and-delegation-awareness`](04-daemon-projection-and-delegation-awareness.md) | Daemon honours per-agent grants; default agent learns who holds what |
| 05 | [`deck-map-and-diagrams`](05-deck-map-and-diagrams.md) | `mcpConnections` finally rendered: agent→connection edges with effective tool counts |
| 06 | [`guide-concept-tour-and-autonomy`](06-guide-concept-tour-and-autonomy.md) | `equip-an-agent` tour, equipment concept node, widened Blueprint equipment section |

Dependency order is strict for 01→02→03 and 01→04. PRPs 05 and 06 depend on
02's read model but are independent of each other.

## Acceptance for the epic as a whole

- Two agents hold the same connection with different tool sets, and each one's
  chat turn can call only its own subset — verified against a real turn, not
  only unit tests.
- Narrowing a connection's workspace tool list immediately reduces both agents'
  effective tools with no further action (decision 2).
- Creating an agent from scratch and hiring one from a blueprint both grant
  equipment without visiting `Capabilities → MCP`.
- The default agent, asked to do something it lacks a tool for, names the agent
  that holds it instead of claiming it cannot be done (decision 3).
- `/deck?view=map` shows the agent→connection edges; `/guide?tour=equip-an-agent`
  runs end to end.

## Known risks

- **The intersection is a silent narrowing.** By decision 2 an owner can revoke
  a tool workspace-wide and an agent's grant keeps a now-dead entry. PRP 01 must
  decide whether the stale entry is pruned on write or left as intent (the
  latter means re-enabling the tool workspace-wide silently re-arms the agent —
  which may be desirable or may be a surprise; call it explicitly, do not let it
  fall out of the implementation).
- **`definition_version` contention.** Three mutation paths will now bump it.
  Two already conflict-check correctly; a third careless one turns every
  concurrent equip into a spurious `definition_conflict`.
- **Composio has no packs.** Any UI that assumes pack-shaped grouping will look
  empty for ~100 of the ~101 connectable things. PRP 03 must render a flat,
  searchable tool list as the primary case and treat packs as a Dapta-only
  enhancement.
