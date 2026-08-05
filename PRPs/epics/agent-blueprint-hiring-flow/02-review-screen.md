# PRP 02: Review-and-Activate Screen for a Hired Agent

> **Epic:** Agent Blueprint Hiring Flow (`agent-blueprint-hiring-flow`)
> **Status:** Proposed
> **Dependencies:** 01 (needs a draft agent to review)

---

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
- A **Discard** option that deletes the draft row outright (a hire that was
  created by mistake, or that the reviewer decides not to keep) — confirm
  whether `agent_fleet_config` rows are hard- or soft-deletable today before
  assuming a plain `DELETE`.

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
