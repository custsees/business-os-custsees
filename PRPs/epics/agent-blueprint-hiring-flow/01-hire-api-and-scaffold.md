# PRP 01: Hire API — Scaffold a Draft Agent from a Blueprint

> **Epic:** Agent Blueprint Hiring Flow (`agent-blueprint-hiring-flow`)
> **Status:** Proposed
> **Dependencies:** `agent-blueprint-taxonomy` epic PRPs 02–03 (needs the
> renamed `Blueprint` type/data and the `agent_fleet_config.blueprint_ids`
> column)

---

## Goal

A new endpoint that, given a blueprint id, creates a draft `agent_fleet_config`
row pre-filled from that blueprint's catalog data: persona seeded from its
description, tools seeded from the union of its owned jobs' `tools[]`,
`blueprint_ids: [id]`, `is_active: false`. Returns the new agent's id so the
caller (PRP 03's button) can navigate straight to the review screen (PRP 02).

## Ground truth to confirm when this PRP starts

- Exact shape of `POST /api/settings/agents` today
  (`src/app/api/settings/agents/route.ts`) — confirmed as of this writing to
  be owner/admin-gated (`isOwnerOrAdmin()`), backed by
  `createServiceClient()` against `agent_fleet_config`, validated via
  `src/lib/agent-fleet-validation.ts` (`fetchToolAllowlist`,
  `invalidDelegateTargets`, `unknownTools`). The hire endpoint should reuse
  this validation, not duplicate it.
- The blueprint's owned job(s) and their `tools[]` — reachable via the
  catalog data layer (`getJobsByBlueprint` per the taxonomy epic's PRP 02
  rename).
- Whether `id` for a new `agent_fleet_config` row is caller-supplied or
  server-generated today (the table's `id` is `text primary key`, not
  `uuid`) — check `NewAgentForm.tsx`'s existing create flow for the current
  id-generation convention, e.g. a slug from the name. The hire flow needs
  the same convention, likely slugged from the blueprint's name with a
  disambiguating suffix if it collides with an existing agent id.

## Detailed changes

### 1. New endpoint (or a parameter on the existing create route)

Recommend `POST /api/settings/agents` gains an optional `sourceBlueprintId`
field rather than a wholly separate route — it's still "create an agent,"
just with a pre-fill source. If the existing route's validation assumes a
fully-formed payload today, a thin wrapper (e.g.
`POST /api/settings/agents/hire`) that resolves the pre-fill and then calls
the same underlying create logic is the fallback if reusing the one route
proves awkward.

### 2. Pre-fill logic

- `persona`: seeded from the blueprint's `what_it_does`/description copy
  (locale-aware — use the installation's default locale, editable
  immediately on the review screen regardless).
- `tools`: union of `tools[]` across every job the blueprint owns (per
  catalog data, deduplicated).
- `blueprint_ids`: `[blueprintId]`.
- `model` / `effort`: leave `null` (falls back to
  `AGENT_MODEL`/`AGENT_EFFORT` per the existing column comments — no new
  default logic needed).
- `is_active`: `false`.
- `name`: the blueprint's display name, editable on the review screen.
- `visible_to_roles`: inherit the table's existing default
  (`{owner,admin}`) unless product wants hired agents visible to members
  immediately — not decided here, defaults apply.

### 3. Response

Return the created row's `id` (and enough of its shape for the caller to
route straight to PRP 02's review screen without a second fetch).

## Verification Plan

### Automated

```bash
npm run typecheck
npm run build
```

### Manual

1. Call the endpoint (or trigger via PRP 03's button once it exists) for a
   blueprint with 2 jobs carrying different `tools[]` — confirm the created
   agent's `tools` is the deduplicated union.
2. Confirm the created row has `is_active: false` and does not appear in
   `GET /api/chat/agents` (the member-facing, thin endpoint) or the `/chat`
   picker.
3. Confirm a non-owner/admin session gets 403 calling this endpoint
   directly, matching the existing route's gate.
