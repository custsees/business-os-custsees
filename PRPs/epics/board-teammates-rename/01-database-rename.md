# PRP 01: Rename `public.agents` → `public.board_teammates`

> **Epic:** Board Teammates Rename (`board-teammates-rename`)
> **Status:** Proposed
> **Dependencies:** None

---

## Goal

Rename the table itself. Confirm every dependent object (7 foreign keys, any
RLS policy or index whose auto-generated name embeds the old table name)
survives the rename or gets an explicit follow-up rename of its own.

## Ground truth (verified against the real schema, 2026-08-05)

`public.agents` (`supabase/migrations/00000000000000_base_schema.sql:140`):

```sql
create table if not exists public.agents (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  role            text not null default 'agent',
  status          text not null default 'idle',
  level           text not null default 'SPC',
  avatar          text not null default '',
  current_task_id uuid references public.tasks(id) on delete set null,
  session_key     text,
  system_prompt   text,
  character       text,
  lore            text,
  user_id         uuid,
  tenant_id       uuid,
  created_at      timestamptz default now(),
  updated_at      timestamptz default now()
);
create index if not exists agents_session_key_idx on public.agents(session_key);
```

7 tables reference `public.agents(id)` via foreign key:
`task_assignees.agent_id`, `saved_views.created_by_agent_id`,
`documents.created_by_agent_id`, `messages.from_agent_id`,
`activities.agent_id`, `notifications.mentioned_agent_id`,
`conversations.agent_id`. None of these need editing for the table rename
itself (Postgres FKs track the referenced table by OID) — this PRP's real
work is finding anything keyed by *name* instead: RLS policies, the
`agents_session_key_idx` index, and any trigger.

## Detailed changes

### 1. Migration

New file `supabase/migrations/<today>_rename_agents_to_board_teammates.sql`:

```sql
-- board-teammates-rename epic, PRP 01. Table rename only — the 7 tables
-- with a foreign key into this one (task_assignees, saved_views, documents,
-- messages, activities, notifications, conversations) need no changes:
-- Postgres foreign keys track the referenced table by OID, not name.
-- Column names on those tables (agent_id, created_by_agent_id, etc.) are
-- deliberately NOT touched by this epic — see its README's scope note.

alter table public.agents rename to board_teammates;
alter index if exists agents_session_key_idx rename to board_teammates_session_key_idx;
-- Any RLS policy created with an explicit name embedding "agents" needs its
-- own `alter policy ... rename to ...` here — enumerate the real policy
-- names from the live schema when this PRP runs (this file was drafted
-- without direct access to a live Supabase project's applied policy names).
```

### 2. RLS policy audit

Before finalizing the migration, list every policy on the table (`select
policyname from pg_policies where tablename = 'agents'`) and rename each one
whose name embeds "agents" for consistency — cosmetic (policies work
regardless of their name), but worth doing in the same pass rather than
leaving half-renamed metadata.

## Verification Plan

### Automated

Migration smoke test against a scratch/staging Supabase project:

```bash
npx supabase db push
```

Then confirm via `psql` or the Supabase dashboard that `board_teammates`
exists, `agents` does not, and all 7 dependent tables' foreign keys still
show as valid (no orphaned constraint errors).

### Manual

1. If any real installation has populated `agents` rows, confirm row count
   and content identical before/after (`select count(*),
   md5(string_agg(id::text, ',' order by id)) from board_teammates`
   compared against a pre-migration snapshot).
2. Confirm the Kanban board UI (task assignee picker) still resolves
   teammate names correctly post-migration — it's reading through
   `task_assignees` → the renamed table, so this is really testing PRP 02's
   app-side changes together with this migration, not this PRP in isolation.
