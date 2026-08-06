# PRP 03: Explicit Fleet Link — `blueprint_ids` + Settings UI

> **Epic:** Agent Blueprint Taxonomy (`agent-blueprint-taxonomy`)
> **Status: ✅ IMPLEMENTED (2026-08-05).** `npm run typecheck`, `npm run
> i18n:lint`, `npm run build`, `npm test -w daemon` (165/165, unaffected) all
> clean. The migration's own acceptance criterion — "apply against a scratch
> Supabase project, confirm all 3 existing rows have `blueprint_ids IS NULL`
> post-migration" — is **not live-verified**: no Supabase project is
> reachable from this environment, the same standing gap every migration-
> bearing PRP in this repo has flagged. The SQL itself mirrors
> `20260804010000_agent_fleet_mode.sql` structurally byte-for-byte (`alter
> table ... add column if not exists` + `comment on column`, no backfill
> statement), which that PRP's own migration smoke test already exercised
> for the identical pattern.
>
> **Real deviations from the written plan:**
> - **Where the blueprint picker's data comes from was an open design
>   question the PRP didn't resolve.** Importing `buildCatalog` directly
>   into a `'use client'` component (`AgentDetailModal.tsx`/
>   `NewAgentForm.tsx`) would pull ~600KB of catalog+copy JSON into the
>   `/settings` route's client bundle — a route that has nothing to do with
>   `/autonomia` today. Computed the blueprint list **server-side** instead,
>   in `GET /api/settings/agents`'s existing handler, and threaded it
>   through the same `capabilities` object `tools`/`skills` already ride —
>   zero new prop-threading pattern, zero client bundle cost.
> - **The explicit `blueprint_ids` link isn't visible to
>   `suggest-blueprint-coverage.ts` through `DeckInventory`** (the fleet
>   inventory `BlueprintsView.tsx` already fetches) — that type mirrors what
>   the **daemon's own** view of the fleet carries, and the daemon has no
>   reason to know about a pure app-side coverage-matching concern. Fetched
>   `blueprint_ids` **separately**, straight from `GET /api/settings/agents`
>   (same owner/admin gate, same local-fetch-behind-`canEdit` pattern the
>   inventory fetch already uses), and added it as a new, explicit parameter
>   to `suggestBlueprintCoverage()` rather than stretching `DeckInventory`'s
>   shape to fit a concern that isn't the daemon's.
> - **The PRP's §4 UI instruction ("`CoverageView.tsx`: distinguish an
>   explicit-link 'deployed' badge from a suggested one") named the wrong
>   file** — `CoverageView.tsx` is the job-status progress dashboard and has
>   zero blueprint-coverage code (confirmed by reading it; no `Skill`/
>   `Blueprint` import exists there). The actual consumer is
>   `BlueprintCoverageBadge.tsx`/`BlueprintDrawer.tsx`. No new "confirmed vs
>   suggested" UI chrome was added there either — judged unnecessary because
>   PRP 02 + this PRP together already made "deployed" *synonymous* with
>   confirmed (nothing fuzzy can produce it anymore), and the existing
>   per-link icon (`Bot` for an agent, `Briefcase` for a job) in the
>   drawer's fulfillment list already communicates which of the two
>   evidence sources backs a given badge. Revisit if that reads as
>   insufficient once someone actually looks at it in a browser.
> - `AgentCard.tsx`'s "Built from N blueprints" count (explicitly optional
>   in the PRP) was cheap enough to add — same chip pattern the skills count
>   already uses.
> - Found and fixed `daemon/README.md`'s stale claim that
>   `/api/settings/agents(/:id)`'s explicit column lists don't include
>   `mode` — true when written, fixed in a prior session's commit, the doc
>   just never caught up. Caught because `blueprint_ids` was about to
>   reintroduce the identical bug (a column absent from an explicit
>   `.select()` list silently never reaching the UI) if not added in all
>   three places per route; documented that checklist inline in the PRP's
>   own ground truth so the next person doesn't rediscover it either.
>
> **Dependencies:** 02 (needs the renamed `Blueprint` type and
> suggestion-engine coverage lib to build the explicit-link-first merge
> against)

---

## Goal

Add `agent_fleet_config.blueprint_ids text[]` — the explicit, owner-declared
link from a real fleet agent to the catalog blueprints it's built from — and
wire it into the agents-admin Settings UI and the coverage calculation, so
coverage becomes derived fact for any agent that declares it, falling back to
PRP 02's suggestion engine only where nothing was declared.

## Ground truth (verified against the real files, 2026-08-05)

`agent_fleet_config` (from
`supabase/migrations/20260721000000_agent_fleet_config.sql`) already has:

```sql
create table if not exists public.agent_fleet_config (
  id                 text primary key,
  name               text not null,
  description        text,
  persona            text not null default '',
  system_prompt_file text,
  model              text,
  effort             text,
  is_default         boolean not null default false,
  is_active          boolean not null default true,
  tools              text[],
  skills             text[],   -- ⚠ this is daemon/skills/ capability packs, NOT catalog blueprints
  can_delegate_to    text[] not null default '{}',
  visible_to_roles   text[] not null default '{owner,admin}',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
```

**The existing `skills` column is a live example of the correct, un-collided
use of the word "skill"** — it already stores real `daemon/skills/<name>`
capability-pack ids, exactly as `docs/AGENT-TAXONOMY.md` §3 says the SDK's
own vocabulary intends. `blueprint_ids` must be a distinct new column, never
merged with or renamed from this one.

`agent_fleet_config.mode` (from `20260804010000_agent_fleet_mode.sql`) is the
precedent to mirror exactly: nullable, `check` constraint, **no backfill
statement** (an `add column` with no default leaves every existing row
`NULL`, which is the desired "declares nothing yet" state for all 3
pre-existing agents), and a `comment on column` explaining the NULL semantics
and pointing back at the PRP that added it.

Settings UI lives in `src/features/agents-admin/` — `AgentDetailModal.tsx`
(edit an existing agent), `NewAgentForm.tsx` (create), `AgentCard.tsx`
(list), `useAgentFleet.ts` (data hook) — backed by
`src/app/api/settings/agents/route.ts` and
`src/app/api/settings/agents/[id]/route.ts`. The completed PRP
`10-settings-tabs-and-agents-config.md` already added model/effort/default/
tools/skills/delegation editing here — `blueprint_ids` is one more field of
the same shape (a multi-select array), not a new UI pattern.

**⚠ These routes do not use `select('*')`.** `route.ts:26` reads an explicit
column list:

```
.select('id, name, description, persona, model, effort, is_default, is_active,
         tools, skills, can_delegate_to, visible_to_roles, avatar, color')
```

`mode` is already missing from it — the `agent_fleet_config.mode` column
added by `autonomy-family-mode` PRP 06 never made it into this list, which
`daemon/README.md` flags explicitly. Adding the migration alone is therefore
**not enough**: a column absent from this list silently never reaches the UI,
with no error anywhere. `blueprint_ids` needs adding in **three places per
route**, not one:

| File | Touch points |
|---|---|
| `route.ts` | the `.select()` list (~L26), the response mapper (~L47-53), the inline zod schema (~L74-77), the `.insert({…})` object (~L116-125) |
| `[id]/route.ts` | the inline zod schema (~L12-17), the `if ('x' in parsed.data)` update guard (~L80-82) |

Consider fixing `mode`'s omission in the same pass — it's the identical bug,
one line, and leaving it means the next person rediscovers it.

## Detailed changes

### 1. Migration: `agent_fleet_config.blueprint_ids`

New file `supabase/migrations/20260805000000_agent_fleet_blueprint_ids.sql`:

```sql
-- agent-blueprint-taxonomy epic, PRP 03 — explicit Blueprint→Agent link,
-- replacing the token-overlap guess in suggest-blueprint-coverage.ts.
--
-- Nullable, no backfill statement on purpose: NULL/empty means "declares no
-- blueprint yet," honest for all 3 pre-existing agents until an owner
-- declares it from Settings. Same carry-over idiom as
-- agent_fleet_config.mode (20260804010000_agent_fleet_mode.sql) and
-- installation_modules elsewhere in this repo.
--
-- Deliberately a NEW column, not a rename of the existing `skills text[]`
-- column on this same table — that column already correctly holds
-- daemon/skills/ capability-pack ids (docs/AGENT-TAXONOMY.md §3). Blueprints
-- and daemon skills are different planes; conflating them here would
-- recreate the exact collision this epic exists to remove.

alter table public.agent_fleet_config
  add column if not exists blueprint_ids text[];

comment on column public.agent_fleet_config.blueprint_ids is
  'Catalog blueprint ids (autonomy catalog skills[]/blueprints[], business or family per this agent''s mode) this agent is built from. NULL/empty = not declared yet — falls back to suggest-blueprint-coverage.ts''s fuzzy match. See PRPs/epics/agent-blueprint-taxonomy/03-fleet-link-and-settings-ui.md.';
```

### 2. API routes

- `src/app/api/settings/agents/route.ts` (create) and `[id]/route.ts`
  (update): accept/persist `blueprint_ids` alongside the existing
  `tools`/`skills`/`can_delegate_to` array fields — same validation shape, no
  new pattern.
- **Payload validation does NOT live in `src/lib/agent-fleet-validation.ts`.**
  That file (read 2026-08-05) exports only `fetchToolAllowlist`,
  `unknownTools`, and `invalidDelegateTargets` — helpers, no schema. The zod
  schemas are **inline in each route** (`route.ts:74-77`,
  `[id]/route.ts:12-17`) and must both gain
  `blueprint_ids: z.array(z.string()).nullable().optional()`, matching the
  existing `tools`/`skills` field shape exactly.
- A `unknownBlueprints(ids, catalog)` helper *does* belong in
  `agent-fleet-validation.ts`, alongside `unknownTools` — but note the
  asymmetry: `unknownTools` degrades to "accept everything" when the daemon
  is unreachable (documented design goal — Settings stays usable with the
  daemon down). The catalog is **local JSON with no network dependency**, so
  a blueprint check can and should be strict, always. Don't copy the
  graceful-degradation branch; it has no reason to exist here.

### 3. Settings UI (`src/features/agents-admin/`)

- `AgentDetailModal.tsx` / `NewAgentForm.tsx`: add a blueprint multi-select
  alongside the existing skills/tools pickers — same component pattern the
  settings-tabs PRP already established for `skills`/`tools`, sourced from
  the active catalog's blueprint list (respecting business/family mode)
  instead of `daemon/skills/`.
- `AgentCard.tsx`: optionally surface a count ("Built from 3 blueprints") —
  nice-to-have, not required for this PRP's acceptance.

### 4. Coverage: explicit-link-first

- `suggest-blueprint-coverage.ts` (PRP 02's renamed file) gains a first pass:
  for a given blueprint id, scan `agent_fleet_config` rows (via whatever the
  app already uses to fetch the fleet — `GET /api/deck/overview` or
  equivalent) for any agent whose `blueprint_ids` contains it. A hit is
  `'deployed'`, sourced from an explicit link, full stop — no token-overlap
  involved. Only blueprints with zero explicit hits fall through to the
  existing fuzzy suggestion, now presented as `'planned'` at best (per PRP
  02).
- `CoverageView.tsx`: distinguish an explicit-link `'deployed'` badge from a
  suggested one in the UI (e.g. a small "confirmed" vs "suggested"
  affordance) — exact visual treatment is an implementation call, not
  specified further here.

## Verification Plan

### Automated

```bash
npm run typecheck
npm run build
```

Plus a migration smoke test: apply against a scratch Supabase project (or
`supabase db push` in CI if one is configured), confirm all 3 existing
`agent_fleet_config` rows have `blueprint_ids IS NULL` post-migration and
nothing else on those rows changed.

### Manual

1. In Settings → Agents, edit an existing agent, declare 1–2
   `blueprint_ids`, save.
2. Open that blueprint's drawer on `/autonomia` — coverage now shows
   `'deployed'` with the agent as an explicit link, not a suggestion.
3. Confirm an agent with `blueprint_ids = NULL` still gets fuzzy-suggested
   coverage exactly as PRP 02 left it — this PRP adds a first pass, it
   doesn't remove the fallback.
4. Confirm the pre-existing `agent_fleet_config.skills` column (daemon
   capability packs) is untouched and unrelated in both the schema and the
   UI — no field should let a user confuse the two.
