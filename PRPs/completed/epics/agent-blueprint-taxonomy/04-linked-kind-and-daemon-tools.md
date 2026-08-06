# PRP 04: Widen `linked_kind`, Daemon `query_blueprints` Tool

> **Epic:** Agent Blueprint Taxonomy (`agent-blueprint-taxonomy`)
> **Status: ✅ IMPLEMENTED (2026-08-05) — epic complete, all 4 PRPs shipped.**
> `npm run typecheck` (both the app and the `daemon` workspace), `npm run
> i18n:lint`, `npm run build`, `npm test -w daemon` (165/165, unaffected)
> all clean.
>
> **Real deviations from the written plan:**
> - **`tool`/`api` have no fleet inventory to pick from — LinkPicker's
>   design had to change more than "add two enum values."** `DeckInventory`
>   only enumerates skills/agents/crons; there's no daemon-provided list of
>   "every MCP tool" or "every API route" to browse. Added a manual-entry
>   section to `LinkPicker.tsx` instead (a kind selector + ref/label text
>   inputs) rather than inventing a fake catalog to make the two new kinds
>   fit the existing pick-from-a-list UI. `handleLinkJob`'s fleet-inventory
>   validation (in `src/app/api/openclaw/action/route.ts`) now only runs for
>   `skill`/`agent`/`cron`; `tool`/`api` are accepted as entered, same as a
>   human typing them into that new section.
> - **`LinkedArtifact.tsx`'s icon fallback would have silently mapped both
>   new kinds to the same `Wrench` icon `'skill'` already uses.** Gave
>   `tool`/`api` their own icons (`Terminal`, `Globe`) instead of letting a
>   ternary fallthrough blur three different evidence kinds into one glyph.
> - **`AutonomyLinkedKind` is declared twice** (`types/index.ts` and
>   `useAutonomyState.ts`, a pre-existing duplication, not something this
>   PRP set out to fix) — both had to be widened, since `LinkPicker.tsx`
>   imports the one in `useAutonomyState.ts`. Left the duplication itself
>   alone; consolidating it is out of this PRP's scope.
> - **`BoardView.tsx` had its own hand-written, narrower copy of the type**
>   (`{ kind: 'skill' \| 'agent' \| 'cron'; ... }` inline on `handleSetLink`,
>   not imported from anywhere) that `tsc` caught immediately once
>   `link_job`'s schema widened — replaced with the real `AutonomyLinkedKind`
>   import.
> - `query_blueprints`' response includes `builtByAgents: { id, name }[]`
>   per blueprint (which `agent_fleet_config` rows declare it via
>   `blueprint_ids`) — the ground truth's "once PRP 03 has shipped" caveat
>   is resolved now that it has (PR #47).
>
> **Not verified:** the migration's constraint-swap smoke test (existing
> rows keep their `linked_kind`, a `'tool'` insert succeeds where it
> previously wouldn't) requires a live Supabase project, unavailable in this
> environment — same standing gap as every migration in this epic. A live
> agent chat turn actually calling `query_blueprints`/`link_job` with
> `kind: 'tool'` is likewise unverified; confirmed by reading the code path
> end to end instead. Browser click-through of the new `LinkPicker` manual-
> entry section — the standing gap across every autonomy epic to date.
>
> **Dependencies:** 03 (blueprint context in daemon tools is most useful once
> `blueprint_ids` actually exists to report on)

---

## Goal

Widen `autonomy_job_state.linked_kind` to accept `tool` and `api` alongside
the existing `skill`/`agent`/`cron`, so a job can be marked `live` with
evidence pointing at the Action kinds the catalog's own model
(`docs/AGENT-TAXONOMY.md` §4) already recognizes but the schema can't record
yet. Add a daemon `query_blueprints` MCP tool and extend `query_jobs` to
return blueprint context.

## Ground truth (verified against the real files, 2026-08-05)

`supabase/migrations/20260801000000_autonomy_map.sql` currently defines:

```sql
status        text not null default 'not_started'
              check (status in ('not_started', 'in_development', 'live')),
notes         text,
linked_kind   text check (linked_kind in ('skill', 'agent', 'cron')),
linked_ref    text,
linked_label  text,
-- Set true when a job is marked 'live' with no linked artifact (PRP 06's
-- selfReported flag) ...
```

`daemon/src/agent/tools/autonomy.ts` currently exposes 3 MCP tools:
`query_jobs`, `update_job_status`, `link_job` (all proxying to
`POST /api/openclaw/action` per `docs/AGENT-SERVER.md`, never touching
Supabase directly — this repo's daemon is stateless about business data by
design, see `AGENTS.md`'s "Divergences from the v1 reference").

## Detailed changes

### 1. Migration: widen `linked_kind`

New file
`supabase/migrations/20260805010000_autonomy_linked_kind_widen.sql`:

```sql
-- agent-blueprint-taxonomy epic, PRP 04 — the catalog's Action layer
-- (docs/AGENT-TAXONOMY.md §4) already covers more than skill/agent/cron;
-- this widens the evidence-link check constraint to match, additively.
-- Existing rows are unaffected: postgres re-validates a check constraint
-- replacement against current data, and every existing linked_kind value
-- is still in the new, wider set.

alter table public.autonomy_job_state
  drop constraint if exists autonomy_job_state_linked_kind_check;

alter table public.autonomy_job_state
  add constraint autonomy_job_state_linked_kind_check
  check (linked_kind is null or linked_kind in ('skill', 'agent', 'cron', 'tool', 'api'));
```

(Exact constraint name must be confirmed against the live schema when this
PRP runs — `drop constraint if exists` makes the guess safe either way, but
grep the actual name from `information_schema` or a fresh `pg_dump` before
finalizing, since Postgres auto-generates constraint names differently
depending on how the original `check` was declared inline vs. named.)

### 2. `LinkPicker` component (app-side)

- `src/features/autonomy/components/board/LinkPicker.tsx` (located
  2026-08-05, so this PRP no longer needs to hunt for it; its only consumer
  is `board/JobDrawer.tsx`) gains two more source types: `tool` (an MCP tool)
  and `api` (an API route).
- The constraint name guessed in step 1 is **correct**: the original is
  declared as an inline column check
  (`linked_kind text check (...)`, `20260801000000_autonomy_map.sql:29`), and
  Postgres auto-names those `<table>_<column>_check` — i.e.
  `autonomy_job_state_linked_kind_check`. Verified by reading the migration;
  the `drop constraint if exists` hedge can stay as belt-and-braces but is
  not load-bearing.

### 3. Daemon: new `query_blueprints` tool + `query_jobs` extension

- `daemon/src/agent/tools/autonomy.ts`: add `query_blueprints`, mirroring
  the existing `query_jobs` tool's shape (proxies to a new or extended
  `POST /api/openclaw/action` action — `query_blueprints` — rather than
  touching Supabase directly, per this daemon's stateless-about-business-data
  rule). Returns blueprint id, name, department, the job ids it owns, and
  (once PRP 03 has shipped) which `agent_fleet_config` rows declare it via
  `blueprint_ids`.
- `query_jobs`: extend its response shape to include each job's owning
  blueprint (id + name), not just the raw catalog fields it returns today.

### 4. App-side API action handler

- `src/app/api/openclaw/action/route.ts` (or wherever `query_jobs` /
  `update_job_status` / `link_job` are actually handled — confirm the exact
  file when this PRP runs): add the `query_blueprints` action, and extend
  `query_jobs`'s handler to join in blueprint context.

## Verification Plan

### Automated

```bash
npm run typecheck
npm run build
```

Migration smoke test: confirm all existing `autonomy_job_state` rows (both
`catalog` scopes) keep their current `linked_kind` values after the
constraint swap, and that inserting a row with `linked_kind = 'tool'` now
succeeds where it would have previously violated the check.

### Manual

1. Mark a job `live` with `linked_kind: 'tool'` via `link_job` (through a
   real or scripted daemon tool call) — confirm it's accepted and renders
   correctly in the job drawer, same as an existing `'skill'`/`'agent'`/
   `'cron'` link does today.
2. Call `query_blueprints` from a live agent chat turn — confirm it returns
   real catalog data plus (if PRP 03 already shipped in the same install)
   real `blueprint_ids` matches, not fabricated coverage.
3. Call `query_jobs` — confirm each job in the response now carries its
   owning blueprint's id/name.
