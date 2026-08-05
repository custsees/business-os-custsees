-- autonomy-family-mode epic, PRP 06 — scope agents to an autonomy mode.
--
-- `mode` is nullable and NO backfill statement is written here on purpose:
-- `add column` with no default leaves every existing row NULL, which is
-- exactly the carry-over rule this PRP is built around (README.md §0.6, D7).
-- The 3 agents running today (operator, assistant, events-scout) are
-- family-flavoured but were authored before this epic existed, under
-- autonomy.mode = 'business' — tagging them 'family' would deactivate the
-- entire fleet the moment business mode is active (the default). NULL means
-- "runs in every mode," matching the repo's established "absent means
-- enabled with defaults" idiom (installation_modules, autonomy_job_state).
--
-- Only agents authored AFTER this epic may carry a non-null mode, and only
-- where a real mode-specific reason exists.

alter table public.agent_fleet_config
  add column if not exists mode text
  check (mode is null or mode in ('business', 'family'));

comment on column public.agent_fleet_config.mode is
  'Autonomy mode this agent belongs to. NULL = every mode (the default, and what every pre-existing agent is backfilled to — no backfill statement needed since add column with no default already leaves it NULL). See PRPs/completed/epics/autonomy-family-mode/06-fleet-mode.md.';
