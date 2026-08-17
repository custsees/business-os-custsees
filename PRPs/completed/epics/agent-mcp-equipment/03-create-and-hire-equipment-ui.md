# PRP 03 — Equipment picker in create and hire

> **Status:** ✅ Implemented 2026-08-14.
> **Epic:** [`agent-mcp-equipment`](README.md). Implements decisions 1, 4, 5.
> **Depends on:** PRPs 01, 02.

## Ground truth from implementation

The create form has no agent id to key a per-agent equipment read on until
after submit — added `GET /api/settings/agents/equipment-catalog` (owner/
admin, no `[id]`) backed by a new `getEquipmentCatalog()` repository
function that reuses PRP 02's `projectAgentEquipment` with an empty grant
set, so every connection projects `isGranted: false` — exactly what a
not-yet-created agent's equipment looks like, with zero new projection
logic.

A real correctness gap surfaced while wiring decision 5's blueprint
pre-fill: the written spec ticked a blueprint's required-pack tools
unconditionally, without checking whether the connection actually has them
enabled workspace-wide. A recommended tool nobody turned on would be
silently invisible in the picker (its tool list is built from
`workspaceTools`, so an unticked-but-not-rendered checkbox has no way to
surface) and would only fail as a `tool_not_enabled` rejection at save
time. Fixed by intersecting the recommendation against the connection's
real `workspaceTools` before ticking anything — `applyBlueprintRecommendation`
and `isBlueprintRecommended` both take the Dapta connection's current tool
list as a required argument now, not just the blueprint id.

Also caught the same "add a `data-tour` anchor with no step" mistake
`dapta-mcp-integration` PRP 06 made and flagged in this epic's own PRP 06 —
added a speculative `data-tour="agents.equipment-tools"` on the picker's
expanded tool list, broke `anchors.test.ts`'s both-directions integrity
check immediately. Removed it; PRP 06 adds the anchor and its tour step
together, as this epic's own PRP 06 doc already specifies.

`AgentDetailModal.tsx` (editing an already-active agent) was deliberately
left untouched — its own existing comment says MCP grants are "read-only
here; managed from Capabilities → MCP's action modal, not from this
editor," which was already the design before this epic and stays true:
this PRP's scope is provisioning (create + hire), matching the epic's own
goal statement ("when an agent is created or HIRED").

## Why

This is the PRP the owner actually asked for. Today:

- `NewAgentForm.tsx` has **zero** MCP references — creating an agent cannot
  grant anything.
- `AgentReviewDaptaEquipment.tsx` (hire/review) is Dapta-only and
  connection-level.

Both need a provider-neutral, tool-level picker.

## What ships

### 1. Shared picker component

New `src/features/agents-admin/components/AgentEquipmentPicker.tsx`, used by
both create and hire so the two screens cannot drift.

Structure per connection:
- Connection header: logo, display name, provider, effective tool count.
- A **flat, searchable tool list** as the primary interaction. Decision 4's
  consequence: packs are a Dapta-only concept
  (`src/lib/mcp-connections/providers/dapta/packs.ts`); ~100 Composio apps have
  only a flat list. A pack-shaped UI would look empty for almost everything.
- Dapta only: pack chips *above* the flat list as a convenience multi-select
  that ticks the pack's tools. Additive sugar, never the only way to select.
- Policy badges reusing the existing six-state vocabulary
  (`safe_read`/`sensitive_read`/`preview`/`commit`/`direct_effect`;
  `restricted` is never selectable and never shown as selectable).
- `inertTools` (PRP 02) rendered **visibly inert** — greyed, labelled "not
  enabled workspace-wide", still checked. This is what makes PRP 01's
  keep-the-stale-entry decision honest; without it, re-enabling a tool
  workspace-wide silently re-arms agents and nobody saw it coming.

### 2. `NewAgentForm`

Add an optional Equipment step. An agent can still be created with no
equipment — do not make this required, most agents will not need remote MCP.

Creation is a two-write flow (create the agent row, then set equipment) because
the agent id must exist before `equip_agent_mcp_connection` can target it. If
the equipment write fails, the agent still exists: report that honestly in the
UI ("agent created, equipment not saved — retry from its detail view") rather
than pretending the whole thing failed or silently swallowing it.

### 3. Hire/review screen

Replace `AgentReviewDaptaEquipment.tsx` with the shared picker.

**Decision 5's pre-fill:** open with `DAPTA_BLUEPRINT_EQUIPMENT`'s mapped tools
already ticked but **not granted**. The grant happens on the owner's explicit
save. The distinction matters and must be visible — a "recommended for this
blueprint" marker on pre-filled entries, and nothing written to
`agent_fleet_config` until save.

The blueprint mapping is Dapta-only today
(`src/features/autonomy/data/equipment/dapta.ts`). For a blueprint with no
mapping, the picker opens empty rather than guessing. Do not invent a
fuzzy-match pre-fill: `agent-blueprint-taxonomy` PRP 02 explicitly tightened
fuzzy inventory matching because it was over-claiming, and a pre-ticked wrong
tool is worse than an empty picker.

### 4. Delete the old path

Once the picker is live in both screens, remove
`AgentReviewDaptaEquipment.tsx` and collapse
`POST /api/mcp/providers/dapta/equip` into PRP 02's route. Two writable
equipment paths is the exact thing `dapta-mcp-integration` PRP 01 forbade.

## i18n

New keys under `settings.agents.equipment.*` in **both** `es.json` and
`en.json`. Run `npm run i18n:lint` before declaring done — it is CI-enforced.

## Files

- `src/features/agents-admin/components/AgentEquipmentPicker.tsx` (new) + tests
  for its pure selection logic (extract to a sibling `lib/` module to stay
  clear of the `server-only` trap).
- `src/features/agents-admin/components/NewAgentForm.tsx`
- `src/features/agents-admin/components/AgentReviewScreen.tsx`
- `src/features/agents-admin/components/AgentReviewDaptaEquipment.tsx` (delete)
- `src/features/agents-admin/hooks/useAgentFleet.ts`
- `src/messages/{es,en}.json`

## Acceptance

- Create an agent with two connections at different tool subsets, in one flow,
  without visiting `Capabilities → MCP`.
- Hire a blueprint with a Dapta mapping: tools pre-ticked, nothing granted until
  save; cancel leaves `agent_fleet_config` untouched.
- Hire a blueprint with no mapping: picker opens empty, no guessing.
- A Composio app with no packs renders a usable flat searchable list.
- An inert granted tool is visibly distinguishable from an active one.
- A member-visible agent surfaces the acknowledgement checkbox before save.
- `npm run i18n:lint`, `npm run typecheck`, `npx vitest run`, `npm run build`
  all clean.

## Cannot verify here

The browser click-through (both themes, both locales, mobile width, keyboard and
focus order, a genuine `member` session) — the standing gap every UI-bearing PRP
in this repo records. No browser in this environment.
