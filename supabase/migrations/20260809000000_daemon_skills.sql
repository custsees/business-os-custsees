-- Daemon skills (fleet-self-service-authoring epic PRP 01): a second,
-- per-installation source for daemon/src/agent/skills.ts's Skill concept —
-- a prompt fragment + tool allowlist an agent equips via agent.skills[].
-- NOT the autonomy catalog's blueprints[] (see docs/AGENT-TAXONOMY.md §1,
-- which resolved this exact name collision once already — do not
-- reintroduce it). Named daemon_skills, not "skills", for the same reason
-- agent_fleet_config isn't named "agents" (20260721000000_agent_fleet_config.sql's
-- own comment) — a bare, generic name invites exactly this kind of collision.

create table if not exists public.daemon_skills (
  id           text primary key,
  name         text not null,
  description  text,
  category     text,
  tools        text[] not null default '{}',
  prompt       text not null default '',
  is_active    boolean not null default true,
  created_by   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.daemon_skills;
create trigger set_updated_at before update on public.daemon_skills
  for each row execute function public.set_updated_at();

alter table public.daemon_skills enable row level security;
-- Service-role access only; zero client RLS policies
