-- Generic per-installation module config (family-finance epic, PRP 01).
-- Lets a white-label installation turn whole surfaces on/off, and pick a mode
-- where a module has variants, from Settings — without code or env changes.
-- Orthogonal to role gating (src/lib/permissions.ts), which stays as-is:
-- roles answer "may THIS USER see it", modules answer "is this surface part
-- of this installation at all".
--
-- NO SEED ROWS on purpose: an absent row means "enabled, default mode", so
-- every existing installation upgrades with zero behavior change.

create table if not exists public.installation_modules (
  module_id   text primary key,           -- 'finances', and whatever opts in later
  enabled     boolean not null default true,
  mode        text,                       -- module-defined variant; finances: 'family' | 'business'
  -- Module-owned knobs. The schema of this object belongs to each module, not
  -- to this table. First consumer: finances' {"base_currency": "USD"} — the
  -- currency every aggregate is COMPUTED in (see PRP 02), not a display flag.
  settings    jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.installation_modules;
create trigger set_updated_at before update on public.installation_modules
  for each row execute function public.set_updated_at();

alter table public.installation_modules enable row level security;
-- Deliberately no client policies: read/write only via createServiceClient()
-- from the session-gated /api/modules (read, any role — the sidebar needs it)
-- and owner-gated /api/settings/modules (write). Same posture as
-- local_event_preferences and calendar_oauth_connections.
