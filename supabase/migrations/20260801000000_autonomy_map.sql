-- ============================================================================
-- Autonomy-map epic, PRP 04 — per-installation overlay state for the
-- AI job-to-be-done board (catalog itself is repo content, see
-- src/features/autonomy/data/ — nothing here duplicates that JSON).
--
-- Two tables:
--   autonomy_job_state  — current status/notes/link per job. Sparse: a job
--                          with no row is 'not_started' with no notes/link,
--                          same "absent means default" posture installation_modules
--                          uses. No FK to a catalog job id (the catalog is a
--                          JSON file, not a table) — reads left-join from the
--                          catalog so an orphaned row is simply invisible.
--   autonomy_job_events — append-only trail of every status/note/link change,
--                          so "when did this go live" survives past the
--                          mutable current-state row. Never edited, only inserted.
--
-- linked_label lives on the state row (not just linked_ref) so a member
-- session — which cannot call the owner/admin-gated Deck inventory endpoint
-- — can still see what a job is linked to (PRP 06). Denormalized and
-- deliberately allowed to go stale if the underlying skill/agent/cron is
-- renamed; re-linking refreshes it.
-- ============================================================================

create table if not exists public.autonomy_job_state (
  job_id        text primary key,
  status        text not null default 'not_started'
                check (status in ('not_started', 'in_development', 'live')),
  notes         text,
  linked_kind   text check (linked_kind in ('skill', 'agent', 'cron')),
  linked_ref    text,
  linked_label  text,
  -- Set true when a job is marked 'live' with no linked artifact (PRP 06's
  -- evidence rule). Cleared automatically when a link is attached while live.
  self_reported boolean not null default false,
  project_id    uuid references public.projects(id) on delete set null,
  updated_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.autonomy_job_state;
create trigger set_updated_at
  before update on public.autonomy_job_state
  for each row execute function public.set_updated_at();

create table if not exists public.autonomy_job_events (
  id         bigserial primary key,
  job_id     text not null,
  kind       text not null check (kind in ('status', 'note', 'link', 'unlink')),
  from_value text,
  to_value   text,
  actor_id   uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists autonomy_job_events_job_idx
  on public.autonomy_job_events (job_id, created_at desc);

-- RLS: same posture as installation_modules — no client policies at all.
-- All access goes through createServiceClient() behind /api/autonomy/state,
-- which enforces hasSession() for reads and isOwnerOrAdmin() for writes.
alter table public.autonomy_job_state enable row level security;
alter table public.autonomy_job_events enable row level security;
