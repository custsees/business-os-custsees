# PRP 01: Hire API — Scaffold a Draft Agent from a Blueprint

> **Epic:** Agent Blueprint Hiring Flow (`agent-blueprint-hiring-flow`)
> **Status:** ✅ Implemented (2026-08-05)
> **Dependencies:** `agent-blueprint-taxonomy` epic PRPs 02–03 (needs the
> renamed `Blueprint` type/data and the `agent_fleet_config.blueprint_ids`
> column)

---

## ✅ Implementation status (2026-08-05)

Shipped as a **new dedicated route**, `POST /api/settings/agents/hire`, not a
flag on the existing `POST /api/settings/agents` — the fallback this PRP
named as the option "if reusing the one route proves awkward." It did: that
route's zod schema requires `id`/`model`/`effort` up front (all non-empty
strings), and a hire call has none of those to give — `model`/`effort` are
meant to land as genuinely `null` per this PRP's own §2 instruction, which
the existing schema can't accept. Building the insert directly in the new
route also means the existing route's validated create-path (used by
`NewAgentForm.tsx`) stays completely untouched — zero risk of this PRP
regressing it.

Pre-fill, exactly as decided in this file: `persona` seeded from
`blueprint.description` (resolved at `DEFAULT_LOCALE`, i.e. `es`),
`tools: null`, `blueprint_ids: [blueprintId]`, `is_active: false`, `name`
from the blueprint's display name. `model`/`effort` left `null` (DB columns
are nullable by design — `20260721000000_agent_fleet_config.sql` — the
daemon fills them from `AGENT_MODEL`/`AGENT_EFFORT` at read time).

Id generation: `slugifyBlueprintId()` + `dedupeAgentId()`
(`src/features/agents-admin/lib/hire.ts`), pure functions with their own
vitest unit tests — the first tests this repo has had at all (see below).
Blueprint ids already satisfy the fleet's id charset per this PRP's own
finding, so slugify is a defensive no-op in the common case; dedupe walks
`-2`, `-3`, … against the fleet's existing ids.

**New: a test runner.** This repo had zero automated tests before this PRP —
every previous epic verified with typecheck/build/i18n-lint/manual QA only.
Added `vitest` (Node environment, no jsdom/React Testing Library — component
rendering stays a manual-QA gap, deliberately, to keep this addition scoped
to testing the new pure logic rather than standing up a full UI test
harness), wired as its own `npm run test` CI step between Typecheck and i18n
lint. `src/features/agents-admin/lib/hire.test.ts` covers `slugifyBlueprintId`
and `dedupeAgentId` (7 cases: passthrough, defensive stripping, base-id-free,
single collision, multiple collisions, and a case guarding against a
substring false-match like `billing-manager-2-legacy`).

Verified: `npm run typecheck`, `npm run test`, `npm run i18n:lint`,
`npm run build` — all green.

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
- **`id` is caller-supplied** (answered 2026-08-05, no longer open):
  `NewAgentForm.tsx:129-134` renders a free-text field the human types by
  hand, validated client-side against `/^[a-z0-9-]+$/` (line 48). There is no
  server-side slug generator to reuse. The hire endpoint must therefore
  **generate** the id — slug the blueprint's name to that same charset, and
  de-duplicate against existing `agent_fleet_config` ids (blueprint
  `billing-manager` → agent `billing-manager`, then `billing-manager-2`, …).
  Blueprint ids already satisfy the regex, so slugging the **blueprint id**
  rather than its display name is the simpler, collision-free-by-construction
  route — prefer it unless product wants the agent id to track a renamed
  agent.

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
- `tools`: **leave `null`.** The original plan here — "union of `tools[]`
  across every job the blueprint owns" — does not survive contact with the
  data, on two independent counts (measured 2026-08-05):

  1. **It's mostly empty.** The union is empty for **42 of 78** business
     blueprints and **40 of 41** family ones (only one job in the entire
     family catalog declares any tool at all). For the large majority of
     hires the pre-fill would contribute nothing.
  2. **It's the wrong vocabulary, and would be rejected.** The catalog's
     `job.tools[]` holds *integration product names* — `Exa`, `Apollo`,
     `Attio`, `Cal.com`, `Firecrawl`, `Google Calendar`. The fleet's
     `tools` column holds *daemon tool ids* — `create_task`, `query_tasks`,
     `add_movement`, `search_history`, `WebSearch`, `Read`
     (`daemon/src/agent/tools/index.ts`, `DAEMON_ALLOWLIST_IDS`). These sets
     are disjoint. Seeding one from the other produces a payload that
     `unknownTools()` rejects **100% of the time** — which this PRP's own
     ground-truth section instructs the implementer to reuse. The plan
     contradicted itself.

  `null` is the correct value and needs no new logic: it already means
  "unrestricted, inherit the daemon's built-in set" (`engine.ts`
  backward-compat path), and the reviewer sets real tools on PRP 02's screen
  where the picker is already populated from the live allowlist.

  The catalog's `job.tools[]` is still **worth showing** on that review
  screen as read-only context — "this blueprint's jobs mention Stripe and
  Wise" is a useful hint to a human choosing tools and integrations. It is
  just not a value that can be written into this column.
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
