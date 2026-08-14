# PRP 03 — Equipment picker in create and hire

> **Status:** Not started.
> **Epic:** [`agent-mcp-equipment`](README.md). Implements decisions 1, 4, 5.
> **Depends on:** PRPs 01, 02.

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
