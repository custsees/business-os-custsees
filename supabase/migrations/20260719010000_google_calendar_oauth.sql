-- Google Calendar OAuth: refresh-token store replacing the local gog CLI +
-- OS keyring. One row per household account slot (personal|business),
-- matching the existing account_type model in calendar_sources/calendar_events
-- (unaffected by this migration). config.ts reads from this table instead of
-- the retired GOOGLE_CALENDAR_ACCOUNT[/_SECONDARY] env vars.

create table if not exists public.calendar_oauth_connections (
  id                        uuid primary key default gen_random_uuid(),
  account_type              text not null check (account_type in ('personal', 'business')),
  account_email             text not null,
  refresh_token             text not null,
  access_token              text,
  access_token_expires_at   timestamptz,
  scope                     text,
  connected_by_profile_id   uuid references public.profiles(id) on delete set null,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  unique (account_type),
  unique (account_email)
);

drop trigger if exists set_updated_at on public.calendar_oauth_connections;
create trigger set_updated_at before update on public.calendar_oauth_connections
  for each row execute function public.set_updated_at();

alter table public.calendar_oauth_connections enable row level security;

-- Deliberately no client-side policies: read/write only via createServiceClient()
-- (service_role), matching calendar_sources/calendar_events/task_calendar_links'
-- existing posture. No new encryption-at-rest layer for v1 -- same protection
-- level as every other calendar table in this schema (RLS + service-role-only).
