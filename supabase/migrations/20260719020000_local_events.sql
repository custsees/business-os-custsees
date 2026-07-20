-- Local events digest (PRP 09): app-configured webpages the family-events-scout
-- cron scrapes daily, plus a dedup store so the Telegram digest never repeats
-- an event it already sent. See PRPs/09-local-events-digest.md for the full design.

create table if not exists public.local_event_sources (
  id          uuid primary key default gen_random_uuid(),
  url         text not null,
  label       text,
  enabled     boolean not null default true,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (url)
);

-- Single-row config (location/interests/kid ages). Fixed id so upserts always
-- target the same row instead of needing a separate "get or create" step.
create table if not exists public.local_event_preferences (
  id          uuid primary key default '00000000-0000-0000-0000-000000000001'::uuid,
  location    text,
  interests   text[] not null default '{}',
  kid_ages    int[] not null default '{}',
  notes       text,
  updated_at  timestamptz not null default now()
);

-- Dedup only — deliberately no description/tags/link columns (v1 has no page to
-- browse them on; see PRP 09's "Future phase"). fingerprint is computed app-side
-- as sha256(source_url + '|' + lower(trim(title)) + '|' + coalesce(event_date, '')).
create table if not exists public.local_event_seen (
  id             uuid primary key default gen_random_uuid(),
  fingerprint    text not null unique,
  source_url     text not null,
  title          text not null,
  event_date     date,
  first_sent_at  timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.local_event_sources;
create trigger set_updated_at before update on public.local_event_sources
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at on public.local_event_preferences;
create trigger set_updated_at before update on public.local_event_preferences
  for each row execute function public.set_updated_at();

alter table public.local_event_sources enable row level security;
alter table public.local_event_preferences enable row level security;
alter table public.local_event_seen enable row level security;
-- Deliberately no client policies: read/write only via createServiceClient()
-- (service_role) from owner/admin-gated API routes and the daemon's gateway-token
-- routes — same posture as calendar_oauth_connections.
