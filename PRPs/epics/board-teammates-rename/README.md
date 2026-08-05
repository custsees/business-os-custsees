# EPIC: Board Teammates Rename (`board-teammates-rename`)

> **Status:** Proposed — decisions recorded, implementation not started
> **Prerequisites:** None (independent of the `agent-blueprint-taxonomy` and
> `agent-blueprint-hiring-flow` epics — different table entirely)
> **Priority:** Low — pure hygiene, no known urgency (decision 4 below)

---

## Goal

Rename `public.agents` — the Kanban board's AI-teammate roster — to
`public.board_teammates`, resolving the third "agent" collision
`docs/AGENT-TAXONOMY.md` §8 flagged and deliberately deferred out of that
epic.

## Decisions (recorded 2026-08-05, before this epic was written)

1. **Name: `board_teammates`.** Confirmed rather than re-run through a full
   naming pass — this was already the name flagged in `AGENTS.md`'s "Known
   alpha gaps."
2. **Rename the real Postgres table**, not a code-only relabel and not a
   new-table-plus-migration. `alter table public.agents rename to
   board_teammates` — metadata-only, every foreign key keeps working
   automatically.
3. **Stays a separate concept forever** — no plan to ever let a real
   `agent_fleet_config` fleet agent be assigned as a board teammate. The two
   tables' lifecycles stay fully independent, same reasoning
   `docs/AGENT-TAXONOMY.md` §4 used to keep the autonomy catalog and the
   fleet from merging.
4. **Pure hygiene, no urgency.** Not blocking anything; pick up whenever
   it's convenient.

## What research for this epic found (beyond what `docs/AGENT-TAXONOMY.md` §8 estimated)

§8 described the blast radius as "live in 5 files across tasks/search/openclaw
routes." Reading the actual schema turned up a wider footprint:

**7 tables carry a foreign key to `public.agents(id)`**, not accounted for by
a "5 files" estimate at all (foreign keys don't show up in a file-based
`grep`, they live in schema): `task_assignees.agent_id`,
`saved_views.created_by_agent_id`, `documents.created_by_agent_id`,
`messages.from_agent_id`, `activities.agent_id`,
`notifications.mentioned_agent_id`, `conversations.agent_id`.

**8 TypeScript/TSX files** reference the table or its FK columns directly:
`src/types/database.ts`, `src/lib/calendar/api-auth.ts`,
`src/features/tasks/components/TaskDetailPanel.tsx`,
`src/features/search/hooks/useSearch.ts`,
`src/app/api/openclaw/action/route.ts`,
`src/app/api/openclaw/event/route.ts`,
`src/app/api/local-first/pull/route.ts`, `src/app/api/deck/recall/route.ts`.
(This repo hand-maintains `src/types/database.ts` — no Supabase codegen file
exists to regenerate.)

**A third "role" collision, previously undocumented anywhere:**
`public.agents` has its own `role text not null default 'agent'` column — a
free-text field, unrelated to both the permissions system's
`owner`/`admin`/`member` and the now-settled Agent Blueprint vocabulary. Not
in scope to fix here (decision 2 is a table rename, not a column audit), but
worth a line in `AGENTS.md` once this epic ships so it isn't a fourth
surprise later.

**Scope call made here, not covered by the 4 decisions above:** this epic
renames the **table only**. The FK *columns* across those 7 dependent tables
(`agent_id`, `created_by_agent_id`, `from_agent_id`, `mentioned_agent_id`)
keep their current names. Renaming the table is metadata-only and doesn't
require touching a single one of those 7 tables' definitions — Postgres
tracks foreign keys by OID, not by name. Renaming every column that embeds
"agent" would multiply this epic's size several times over for a "pure
hygiene, no rush" item (decision 4), and it's a separate, smaller judgment
call than the table identity this epic is actually about. Flagged here
explicitly rather than assumed silently — revisit if it turns out
half-renamed columns read as more confusing than the original collision.

## Scope

| Area | What changes | PRP |
|---|---|---|
| Database | `alter table rename`, confirm RLS policies / indexes referencing the old name still resolve | [01](01-database-rename.md) |
| App code | 8 TS/TSX files + `src/types/database.ts`, table name string literals | [02](02-app-side-rename.md) |

## Sub-PRP execution plan

1. **[01-database-rename.md](01-database-rename.md)** — the migration, plus
   a verification pass over RLS/index names.
2. **[02-app-side-rename.md](02-app-side-rename.md)** — every
   `.from('agents')` / hand-maintained type reference updated to
   `board_teammates`.

## Deliberately out of scope

- Renaming the 7 dependent tables' FK columns (`agent_id` etc.) — see the
  scope call above.
- Fixing `public.agents.role`'s naming collision — noted for a future pass,
  not this one.
- Any merge with `agent_fleet_config` — ruled out permanently by decision 3,
  not just deferred.

## Verification & acceptance criteria

- [ ] `npm run typecheck` / `npm run build` pass
- [ ] All 7 dependent tables' foreign keys still resolve post-migration (a
      fresh `\d board_teammates` and a spot-check `select` through each FK)
- [ ] Existing Kanban board data (any populated `agents`/`board_teammates`
      rows) is untouched — row count and content identical before/after
- [ ] No remaining reference to `.from('agents')` or `public.agents`
      anywhere in `src/` or `supabase/migrations/` (new migrations
      referencing the old name for historical `alter`/`comment on`
      statements are expected and fine)
- [ ] `AGENTS.md` gets its "Known alpha gaps" note updated to reflect this
      shipped, replacing the still-open flag
