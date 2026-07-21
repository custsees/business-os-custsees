-- Agent fleet config (PRP 13): moves the daemon's agent fleet from the
-- git-ignored, rebuild-only daemon/agents.json to Supabase, so an owner/admin
-- can create/edit/disable agents from Settings with no file, server access,
-- or daemon rebuild. See PRPs/13-agent-fleet-supabase-config.md.
--
-- id is a plain text slug ("operator", "assistant", ...), NOT a generated
-- uuid: chat_sessions.agent_id, cron agentId, and can_delegate_to entries are
-- all plain string ids throughout the daemon and app already (see
-- 20260719000000_agent_access.sql's own comment on why chat_sessions.agent_id
-- is text, not a uuid FK) — a uuid PK here would need a translation layer
-- everywhere for no benefit.
--
-- Named agent_fleet_config, deliberately NOT "agents": public.agents already
-- exists (the Kanban board's AI-teammate roster, uuid PK, a different concept)
-- and confusing the two was already a real bug once (PRPs/11-brain-cron-ingestion-bug.md).

create table if not exists public.agent_fleet_config (
  id                 text primary key,
  name               text not null,
  description        text,
  persona            text not null default '',
  system_prompt_file text,              -- legacy override; set only for un-migrated installations
  model              text,              -- null falls back to AGENT_MODEL
  effort             text,              -- null falls back to AGENT_EFFORT
  is_default         boolean not null default false,
  is_active          boolean not null default true,
  tools              text[],            -- null = unrestricted, same semantics as agents.json today
  skills             text[],
  can_delegate_to    text[] not null default '{}',
  visible_to_roles   text[] not null default '{owner,admin}',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- At most one ACTIVE default: a partial unique index on a constant
-- expression — any two rows both matching the predicate would collide on the
-- same indexed value. "At least one" is enforced at the API route level
-- (can't disable/un-default the last one), mirroring how
-- daemon/src/agent/registry.ts's update() already rejects a bare
-- `default: false` today.
drop index if exists agent_fleet_config_one_active_default;
create unique index agent_fleet_config_one_active_default
  on public.agent_fleet_config ((true))
  where is_default and is_active;

drop trigger if exists set_updated_at on public.agent_fleet_config;
create trigger set_updated_at before update on public.agent_fleet_config
  for each row execute function public.set_updated_at();

alter table public.agent_fleet_config enable row level security;
-- Deliberately no client policies: read/write only via createServiceClient()
-- (service_role) from owner/admin-gated Settings routes and the daemon's
-- gateway-token route (GET /api/openclaw/agents-config) — same posture as
-- local_event_sources/local_event_preferences/calendar_oauth_connections.
