# PRP 02: Review-and-Activate Screen for a Hired Agent

> **Epic:** Agent Blueprint Hiring Flow (`agent-blueprint-hiring-flow`)
> **Status:** ✅ Implemented (2026-08-05)
> **Dependencies:** 01 (needs a draft agent to review)

---

## ✅ Implementation status (2026-08-05)

**Routing:** this PRP's own ground-truth question ("check how the Settings
Agents tab currently routes") turned up that Agents doesn't live under
`/settings` at all anymore (moved to `/capabilities?tab=agents` in the
completed `25-capabilities-hub` PRP) and that surface is entirely
query-param-driven (`useCapabilitiesParams`), not per-view Next.js routes.
The "dedicated new screen" is `AgentReviewScreen.tsx`, rendered by
`AgentsTab.tsx` in place of the card grid whenever `?item=<id>&review=1` is
present **and** that agent is still `isActive: false` — full page real
estate, not a `Modal` (decision 3), reached via this repo's actual routing
convention rather than a new URL shape invented for this one screen. A stale
`review=1` on an already-activated agent falls through to the normal grid —
no dead-end error state needed.

**Field editors: NOT extracted from `AgentDetailModal.tsx`.** That file's
edit-mode JSX (persona textarea, tools/skills checkbox grids, etc.) isn't
already broken into reusable sub-components — extracting them would mean
restructuring a large, working, already-exercised modal to serve a second
caller, for a field set this screen only partially needs (no id, description,
avatar/color, delegation, or visible-to-roles fields — those don't matter for
a just-hired draft with no sessions/mentions yet). `AgentReviewScreen.tsx`
is new, smaller, purpose-built JSX instead: name, model, effort, persona,
tools, skills. Some duplication with the modal's edit mode; judged lower-risk
than a same-PRP refactor of code this screen isn't the only consumer of.

**A real gap found and fixed: there was no way to ever activate a draft.**
`AgentPatch`/`patchAgentSchema` had no `isActive` field at all — PATCH could
set `is_default`, `tools`, `blueprintIds`, everything except the one flag
PRP 01's draft needs flipped. Added `isActive: z.literal(true).optional()`
(only `true` accepted — the existing `DELETE` route is the only way back to
`false`, mirroring the `default` field's own one-directional shape) to both
the route and `AgentPatch`. Without this, "Activate" in this PRP's own
acceptance criteria would have had nothing to call.

**Discard: the specified predicate alone isn't airtight, so a second check
was added.** `isDiscardableDraft()` implements exactly the shape this PRP
recommends (`is_active=false && is_default=false && blueprint_ids
non-empty`) — but that shape is *not* unique to a never-activated draft: a
real, previously-live agent that still carries `blueprint_ids` and gets
soft-deleted via the *existing* `DELETE` route lands in the identical state.
`isDiscardableDraft()`'s own test suite documents this exact false positive
rather than silently "fixing" it into a different, undocumented predicate.
The `?hard=true` branch on `DELETE /api/settings/agents/:id` layers one more
check on top — zero `chat_sessions` rows referencing the agent id
(`chat_sessions.agent_id` is plain text, no FK, confirmed against
`20260719000000_agent_access.sql`) — closing the gap in practice without
touching the specified predicate. The reachable UI path to `hard=true` is
also scoped to this one screen, immediately post-hire, not exposed as a
general "discard any disabled agent" action.

**Blueprint context: a new small per-agent endpoint, not a client catalog
import.** `GET /api/settings/agents/:id/blueprint-context` resolves
department + owned jobs server-side via `buildCatalog(mode)`, mirroring the
taxonomy epic's PRP 03 "don't import the ~600KB catalog into a client
bundle" rule — scoped to one agent's one blueprint rather than folding every
blueprint's job list into the already-shared `GET /api/settings/agents`
response.

**Tests:** `isDiscardableDraft()` gets the same vitest treatment as PRP 01's
slug/dedupe helpers — 5 cases, including the documented false positive above.

Verified: `npm run typecheck`, `npm run test`, `npm run i18n:lint`,
`npm run build` — all green.

## Goal

A dedicated screen — not the existing `AgentDetailModal` — that opens right
after a hire, showing the blueprint context the generic editor has no reason
to display (which department, which job(s), why this persona/tools were
suggested), the same editable fields the generic editor already has
(name/persona/model/effort/tools/skills/delegation — reuse those field
components rather than rebuild them), and an explicit **Activate** action.

## Ground truth to confirm when this PRP starts

- `AgentDetailModal.tsx`'s internal field components — the decision to build
  a separate screen (not reuse the modal wholesale) was made explicitly, but
  rebuilding every field editor from scratch would contradict "don't add
  abstractions beyond what's needed." Check whether `AgentDetailModal.tsx`'s
  field editors (persona textarea, tools multi-select, etc.) are already
  broken into reusable sub-components before deciding how much of PRP 02 is
  new code vs. composition of existing pieces.
- Routing convention for a new full-screen (vs. modal) surface under
  `/settings` or `/capabilities` — check how the Settings Agents tab
  currently routes before picking a URL shape for this screen.

## Detailed changes

### 1. New screen/route

A screen (route TBD — likely nested under wherever `agents-admin` already
renders, e.g. `/settings/agents/[id]/review` or similar; confirm against the
actual routing convention in use) that:

- Loads the draft agent by id (from PRP 01's response).
- Shows a header with blueprint context: department, blueprint
  name/description, the job(s) it owns (id + name, linking back to
  `/autonomia` if useful).
- Renders the same editable fields `AgentDetailModal` exposes today (name,
  persona, model, effort, tools, skills, can_delegate_to) — composed from
  shared field components if they exist, otherwise a judgment call for
  whoever implements this PRP.
- An **Activate** button that flips `is_active: true` (via the existing
  update route) and returns to the blueprint drawer or the agent's normal
  detail view.
- A **Discard** option for a hire created by mistake. **The open question is
  answered (2026-08-05): today's `DELETE /api/settings/agents/[id]` is a soft
  delete** — it sets `is_active: false` (`[id]/route.ts:118`) and refuses
  outright if the row is `is_default`. Reusing it on a discarded draft would
  leave the row behind forever, and since the draft is *already*
  `is_active: false` from PRP 01, calling it would be a no-op that looks like
  success.

  So Discard needs a genuine hard-delete path that does not exist yet.
  Recommended shape, to avoid weakening the existing route: a narrow
  `DELETE …?hard=true` branch (or a separate route) that hard-deletes **only**
  when the row is a never-activated draft — `is_active = false` **and**
  `is_default = false` **and** `blueprint_ids` is non-empty. That predicate
  makes it structurally impossible to hard-delete a real, previously-live
  agent through this path, which is exactly why the existing route soft-deletes
  in the first place.

  Check for FK dependents before finalizing: `chat_sessions.agent_id` and cron
  `agentId` reference fleet ids as **plain text, not FKs**
  (`20260721000000_agent_fleet_config.sql`'s own comment), so a hard delete
  won't be blocked by the database — but a draft that was never activated
  cannot have accumulated sessions anyway.

### 2. What this screen does NOT need to solve

- It's a single-blueprint review screen — decision 5 (one blueprint per
  hire) means there's never more than one blueprint's context to show here.
- It doesn't need a "compare to existing agents" view — decision 2 means
  every hire is a new agent, not a merge candidate.

## Verification Plan

### Automated

```bash
npm run typecheck
npm run build
npm run i18n:lint
```

### Manual

1. Hire a blueprint, land on this screen — confirm the blueprint context
   (department, owned jobs) renders correctly.
2. Edit the persona, click Activate — confirm the agent now appears in
   `/chat`'s picker and `GET /api/chat/agents`.
3. Hire a blueprint, click Discard — confirm the draft row is gone and no
   orphaned reference is left in `blueprint_ids` anywhere else.
