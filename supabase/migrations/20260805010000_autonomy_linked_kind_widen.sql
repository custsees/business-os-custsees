-- agent-blueprint-taxonomy epic, PRP 04 — the catalog's Action layer
-- (docs/AGENT-TAXONOMY.md §4) already covers more than skill/agent/cron;
-- this widens the evidence-link check constraint to match, additively.
-- Existing rows are unaffected: postgres re-validates a check constraint
-- replacement against current data, and every existing linked_kind value
-- is still in the new, wider set.
--
-- Constraint name confirmed against 20260801000000_autonomy_map.sql: the
-- original is an inline column check (`linked_kind text check (...)`), and
-- Postgres auto-names those `<table>_<column>_check`. `drop constraint if
-- exists` is belt-and-braces in case that guess is ever wrong.

alter table public.autonomy_job_state
  drop constraint if exists autonomy_job_state_linked_kind_check;

alter table public.autonomy_job_state
  add constraint autonomy_job_state_linked_kind_check
  check (linked_kind is null or linked_kind in ('skill', 'agent', 'cron', 'tool', 'api'));
