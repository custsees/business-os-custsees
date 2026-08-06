# EPIC: Board Teammates Rename (`board-teammates-rename`)

> **Status:** ✅ Done (2026-08-05) — both PRPs shipped, PRs #54-#55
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

## Decisions, round 2 (recorded 2026-08-05, after a deeper analysis pass)

The four decisions above only ever covered the table identity. A follow-up
pass specifically investigated the `role` column and the 7 tables' FK column
names — both flagged but left unresolved in the research note below. That
pass added four more decisions:

5. **`role` stays, renamed to `title`.** It's not dead weight — confirmed
   live in `TaskDetailPanel.tsx`'s `@mention` picker (see below) — so
   dropping it would be a visible UI regression for zero-evidence reasons.
   Scope is `role` only; the table's other flavor fields (`level`,
   `character`, `lore`) are explicitly out of this pass.
6. **The hand-maintained `export interface Agent` in `src/types/database.ts`
   is renamed too**, e.g. to `BoardTeammate` — the fourth "agent" collision,
   found during this pass, in the same file PRP 02 already has to edit for
   the table rename. Near-zero marginal cost to fix in the same pass.
7. **The 7 tables' FK column rename (`agent_id` → `teammate_id` etc.) is
   confirmed declined, not just assumed.** The original research note below
   already made this scope call as a judgment call; this round put it to a
   direct decision instead, and the answer held: table rename alone is
   enough for now. (If it ever does happen, the follow-up call was to use
   three *different* names — `assignee_id`/`actor_id`/something
   speaker-shaped — for the three tables that currently all reuse the bare
   `agent_id`, rather than one uniform replacement, since the three
   relationships aren't actually the same thing.)
8. **Switching `database.ts` to real Supabase-generated types
   (`supabase gen types`) is worth doing, but not as part of this epic.**
   It would make every future rename free instead of hand-edited — directly
   relevant to why decision 7 declined the column rename — but it's a
   tooling change, not a naming fix, and bundling it risks turning a small
   epic into an open-ended infrastructure project. Tracked as a separate
   future idea, not scoped further here.

### Still open, not decidable from the repo alone

**Is `public.agents` actually populated in any real installation?** No code
path anywhere in this app creates a row in this table — `resolveAgentId()`
in `openclaw/action/route.ts` only ever looks up existing agents by
`session_key`/name/`uuid`, never creates one — and no seed data ships with
the repo. That makes the RPG-flavored roster (`level` defaulting to `'SPC'`,
plus `character`/`lore`) read like scaffolding that stalled rather than a
finished feature, but this couldn't be confirmed either way without checking
a live installation's Supabase project. Whether that check finds real rows
or an empty table determines a bigger, separate question this epic
deliberately does **not** answer: finish the feature (build the missing
"create a teammate" UI) or reconsider/remove it if nothing ever populated
it. Not scoped into any epic yet — flagged here so it isn't lost, the same
way the FK column question was flagged before it got its own decision.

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
`owner`/`admin`/`member` and the now-settled Agent Blueprint vocabulary. A
follow-up pass (decisions 5–8 above) confirmed it's live — rendered in
`TaskDetailPanel.tsx`'s `@mention` picker as a small tag next to the
teammate's name and avatar (`src/features/tasks/components/TaskDetailPanel.tsx:772`)
— and **is now in scope**: renamed to `title` alongside the table rename.

**Scope call made here, confirmed by decision 7 above:** this epic renames
the **table** (plus, as of decisions 5–6, the `role` column and the TS
`Agent` type) but not the FK *columns* across the 7 dependent tables
(`agent_id`, `created_by_agent_id`, `from_agent_id`, `mentioned_agent_id`).
Renaming the table is metadata-only and doesn't require touching a single
one of those 7 tables' definitions — Postgres tracks foreign keys by OID,
not by name. Renaming every column that embeds "agent" would multiply this
epic's size several times over for a "pure hygiene, no rush" item (decision
4). This was originally a judgment call in this document; it's now a
confirmed decision — revisit if it turns out half-renamed columns read as
more confusing than the original collision.

## Scope

| Area | What changes | PRP |
|---|---|---|
| Database | `alter table rename`, `role` → `title` column rename, confirm RLS policies / indexes referencing the old name still resolve | [01](01-database-rename.md) |
| App code | 8 TS/TSX files + `src/types/database.ts` (table name string literals, `Agent` → `BoardTeammate` type, `role` → `title` field) | [02](02-app-side-rename.md) |

## Sub-PRP execution plan

1. **[01-database-rename.md](01-database-rename.md)** ✅ — the migration,
   plus a verification pass over RLS/index names. Confirmed by grep: exactly
   one RLS policy exists on this table (the base schema's generic
   `<table>_authenticated_all`), no later migration added a second one.
2. **[02-app-side-rename.md](02-app-side-rename.md)** ✅ — every
   `.from('agents')` / hand-maintained type reference updated to
   `board_teammates`. Touched one file beyond the original 8: `SearchDialog.tsx`,
   necessary follow-through for the `SearchResult['type']` rename — see its
   own status block.

## Deliberately out of scope

- Renaming the 7 dependent tables' FK columns (`agent_id` etc.) — confirmed
  declined for now, see decision 7 and the scope call above.
- Switching `database.ts` to Supabase-generated types — worth doing
  (decision 8), but as its own separately-scoped future item, not folded
  into this epic.
- Building a "create a teammate" UI, or removing `public.agents` if it turns
  out unused — genuinely blocked on checking a live installation, see "Still
  open" above. Not scoped into this or any epic yet.
- Any merge with `agent_fleet_config` — ruled out permanently by decision 3,
  not just deferred.
- Auditing the table's other flavor fields (`level`, `character`, `lore`,
  `avatar`, `status`) — decision 5 scoped this pass to `role` only.

## Verification & acceptance criteria

- [x] `npm run typecheck` / `npm run build` pass — plus `npm run test` /
      `npm run i18n:lint`, both introduced since this epic's decisions were
      first recorded
- [ ] All 7 dependent tables' foreign keys still resolve post-migration (a
      fresh `\d board_teammates` and a spot-check `select` through each FK)
      — no live Supabase project reachable from this environment, the same
      standing gap every migration-bearing PRP in this repo has flagged
- [ ] Existing Kanban board data (any populated `agents`/`board_teammates`
      rows) is untouched — same live-project gap as above
- [x] No remaining reference to `.from('agents')` or bare `Agent` TS type
      anywhere in `src/` — confirmed by repo-wide grep after every edit
      (migrations referencing the old name in historical `alter`/`comment
      on` statements, expected and fine, are unaffected)
- [x] The `@mention` picker in `TaskDetailPanel.tsx` renders `agent.title`
      (was `agent.role`) — code-verified; live rendering not exercised (no
      browser in this environment)
- [x] No remaining reference to the bare `Agent` TS interface — renamed to
      `BoardTeammate` everywhere, including its 3 uses as an optional
      joined-relation field type on `Message`/`Activity`/`Conversation`
- [x] `AGENTS.md`'s "Known alpha gaps" note updated to reflect this shipped
      — including a pointer to the still-unresolved "is this table actually
      used anywhere" question, which this epic did not answer (see "Still
      open" above)
