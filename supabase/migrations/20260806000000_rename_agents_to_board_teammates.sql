-- board-teammates-rename epic, PRP 01 — resolves the third "agent" collision
-- docs/AGENT-TAXONOMY.md §8 flagged and deliberately deferred: public.agents
-- (the Kanban board's AI-teammate roster) is a different concept entirely
-- from agent_fleet_config (the daemon's fleet) and the autonomy catalog's
-- Agent Blueprints. Renamed here to public.board_teammates.
--
-- The 7 tables with a foreign key into this one (task_assignees, saved_views,
-- documents, messages, activities, notifications, conversations) need no
-- changes: Postgres tracks foreign keys (and triggers) by OID, not by name,
-- so they keep resolving automatically. Their FK column names (agent_id,
-- created_by_agent_id, from_agent_id, mentioned_agent_id) are deliberately
-- NOT touched by this epic — see PRPs/completed/epics/board-teammates-rename/
-- README.md's scope note (decision 7: confirmed declined, table/role rename
-- is enough for now).
--
-- `role` -> `title`: not dead weight, confirmed live in
-- TaskDetailPanel.tsx's @mention picker (decision 5) — kept, renamed rather
-- than dropped, since it collides with neither the owner/admin/member
-- permissions role nor the settled Agent Blueprint vocabulary once renamed.

alter table public.agents rename to board_teammates;
alter table public.board_teammates rename column role to title;
alter index if exists agents_session_key_idx rename to board_teammates_session_key_idx;

-- The base schema's RLS setup (00000000000000_base_schema.sql) creates one
-- generic policy per operational table, named `<table>_authenticated_all`.
-- ALTER POLICY has no IF EXISTS form — this table is foundational and has
-- always shipped with this exact policy since the base schema, so it is
-- trusted to exist unconditionally, same as the `alter table ... rename
-- column` above.
alter policy "agents_authenticated_all" on public.board_teammates rename to "board_teammates_authenticated_all";
