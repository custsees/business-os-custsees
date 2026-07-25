-- ============================================================================
-- PRP 16 — Projects on /board
-- Projects group tasks (a colored bucket + open/closed lifecycle). Tasks gain
-- project_id (nullable FK, cascade-unassign on project delete) and completed_at
-- (captured by a trigger so closure analytics work regardless of who flips the
-- status: the UI drag, the agent, the Todoist sync, or /api/tasks).
-- Append-only + idempotent (IF NOT EXISTS / drop-if-exists guards).
-- ============================================================================

create table if not exists public.projects (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  color      text not null default '#6366f1',
  position   integer not null default 0,
  status     text not null default 'active' check (status in ('active', 'closed')),
  closed_at  timestamptz,
  tenant_id  uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists projects_status_idx   on public.projects(status);
create index if not exists projects_position_idx on public.projects(position);

-- Keep updated_at fresh (same generic trigger every other table uses).
drop trigger if exists set_updated_at on public.projects;
create trigger set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- Task ↔ project link. on delete set null = deleting a project unassigns its
-- tasks (they survive), never deletes them.
alter table public.tasks add column if not exists project_id uuid
  references public.projects(id) on delete set null;
alter table public.tasks add column if not exists completed_at timestamptz;
create index if not exists tasks_project_id_idx on public.tasks(project_id);

-- completed_at capture: the single choke point every writer already passes
-- through is the DB itself. A task entering 'done' stamps completed_at (unless
-- already set); leaving 'done' clears it. No app/agent/sync code has to know.
create or replace function public.set_task_completed_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'done' and (old.status is distinct from 'done') then
    if new.completed_at is null then
      new.completed_at = now();
    end if;
  elsif new.status is distinct from 'done' and old.status = 'done' then
    new.completed_at = null;
  end if;
  return new;
end;
$$;

drop trigger if exists set_task_completed_at on public.tasks;
create trigger set_task_completed_at
  before update on public.tasks
  for each row execute function public.set_task_completed_at();

-- Also cover INSERT'd-as-done tasks (rare, but keeps the field honest).
create or replace function public.set_task_completed_at_insert()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'done' and new.completed_at is null then
    new.completed_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists set_task_completed_at_insert on public.tasks;
create trigger set_task_completed_at_insert
  before insert on public.tasks
  for each row execute function public.set_task_completed_at_insert();

-- RLS: same posture as tasks/labels — authenticated users get full CRUD;
-- privileged writes still go through service-role API routes.
alter table public.projects enable row level security;
drop policy if exists projects_authenticated_all on public.projects;
create policy projects_authenticated_all on public.projects
  for all to authenticated using (true) with check (true);
