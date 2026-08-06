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
  'Catalog blueprint ids (autonomy catalog blueprints[], business or family per this agent''s mode) this agent is built from. NULL/empty = not declared yet — falls back to suggest-blueprint-coverage.ts''s fuzzy match. See PRPs/completed/epics/agent-blueprint-taxonomy/03-fleet-link-and-settings-ui.md.';
