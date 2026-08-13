-- Connection → Action Builder (PRP 06)
--
-- Supabase is authoritative for Action definitions, encrypted Connection
-- material, grants, activation state, and metadata-only invocations. The
-- daemon may retain only a public definition cache and scheduler configuration
-- under the explicit Constitution II operational-state exception.

create table if not exists public.daemon_custom_actions (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{0,59}$'),
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text not null check (char_length(trim(description)) between 1 and 1000),
  provider text not null check (char_length(trim(provider)) between 1 and 60),
  method text not null default 'POST' check (method in ('GET', 'POST', 'PUT', 'PATCH')),

  endpoint_ciphertext text,
  endpoint_iv text,
  endpoint_tag text,
  secret_key_version smallint not null default 1 check (secret_key_version > 0),
  endpoint_host text,
  connection_revoked_at timestamptz,

  request_template jsonb,
  query_template jsonb not null default '{}'::jsonb,
  input_params jsonb not null default '[]'::jsonb,

  is_active boolean not null default false,
  activated_at timestamptz,
  definition_version integer not null default 1 check (definition_version > 0),
  last_tested_version integer check (last_tested_version is null or last_tested_version > 0),
  last_tested_at timestamptz,
  last_test_ok boolean,
  last_test_message text,
  last_used_at timestamptz,
  last_use_ok boolean,

  origin_job_id text,
  generated_skill_id text,
  generated_cron_id text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint daemon_custom_actions_endpoint_envelope_check check (
    (endpoint_ciphertext is null and endpoint_iv is null and endpoint_tag is null)
    or (endpoint_ciphertext is not null and endpoint_iv is not null and endpoint_tag is not null)
  ),
  constraint daemon_custom_actions_revoked_inactive_check check (
    connection_revoked_at is null or is_active = false
  )
);

create table if not exists public.daemon_custom_action_runs (
  id uuid primary key default gen_random_uuid(),
  invocation_id text not null unique,
  action_id text not null references public.daemon_custom_actions(id) on delete cascade,
  source text not null check (source in ('test', 'agent', 'cron')),
  agent_id text,
  actor_kind text not null check (actor_kind in ('user', 'channel', 'system', 'setup_test')),
  actor_user_id uuid,
  actor_channel text,
  status text not null default 'pending' check (status in ('pending', 'ok', 'error')),
  ok boolean,
  http_status integer,
  duration_ms integer,
  error_code text,
  created_at timestamptz not null default now(),

  constraint daemon_custom_action_runs_duration_check check (
    duration_ms is null or duration_ms >= 0
  ),
  constraint daemon_custom_action_runs_actor_source_check check (
    (source = 'test' and actor_kind = 'setup_test' and actor_user_id is null and actor_channel is null)
    or (source = 'agent' and actor_kind = 'user' and actor_user_id is not null and actor_channel is null)
    or (source = 'agent' and actor_kind = 'channel' and actor_user_id is null and actor_channel = 'telegram')
    or (source = 'cron' and actor_kind = 'system' and actor_user_id is null and actor_channel is null)
  ),
  constraint daemon_custom_action_runs_final_state_check check (
    (status = 'pending' and ok is null)
    or (status in ('ok', 'error') and ok is not null)
  )
);

alter table public.agent_fleet_config
  add column if not exists custom_action_ids text[];

alter table public.daemon_custom_actions enable row level security;
alter table public.daemon_custom_action_runs enable row level security;

create index if not exists daemon_custom_actions_active_idx
  on public.daemon_custom_actions (is_active)
  where is_active = true;

create index if not exists daemon_custom_action_runs_action_created_idx
  on public.daemon_custom_action_runs (action_id, created_at desc);

create index if not exists daemon_custom_action_runs_action_source_created_idx
  on public.daemon_custom_action_runs (action_id, source, created_at desc);

drop trigger if exists set_daemon_custom_actions_updated_at on public.daemon_custom_actions;
create trigger set_daemon_custom_actions_updated_at
  before update on public.daemon_custom_actions
  for each row execute function public.set_updated_at();

create or replace function public.activate_daemon_custom_action(
  p_action_id text,
  p_definition_version integer,
  p_direct_agent_ids text[],
  p_member_exposure_acknowledged boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  action_row public.daemon_custom_actions%rowtype;
  member_visible boolean := false;
begin
  select * into action_row
  from public.daemon_custom_actions
  where id = p_action_id
  for update;

  if not found then
    raise exception 'action_not_found';
  end if;
  if action_row.connection_revoked_at is not null then
    raise exception 'connection_revoked';
  end if;
  if action_row.definition_version <> p_definition_version then
    raise exception 'definition_conflict';
  end if;
  if action_row.endpoint_ciphertext is null or action_row.last_test_ok is not true
    or action_row.last_tested_version is distinct from action_row.definition_version then
    raise exception 'current_test_required';
  end if;
  if coalesce(array_length(p_direct_agent_ids, 1), 0) = 0 then
    raise exception 'no_effective_grant';
  end if;

  select exists(
    select 1 from public.agent_fleet_config
    where id = any(p_direct_agent_ids)
      and coalesce(visible_to_roles, '{}'::text[]) @> array['member']::text[]
  ) into member_visible;
  if member_visible and not p_member_exposure_acknowledged then
    raise exception 'member_exposure_ack_required';
  end if;

  update public.agent_fleet_config
  set custom_action_ids = array(
    select distinct action_id
    from unnest(coalesce(custom_action_ids, '{}'::text[]) || array[p_action_id]) as action_id
  )
  where id = any(p_direct_agent_ids);

  update public.daemon_custom_actions
  set is_active = true,
      activated_at = coalesce(activated_at, now())
  where id = p_action_id;

  return jsonb_build_object('actionId', p_action_id, 'active', true);
end;
$$;

revoke all on function public.activate_daemon_custom_action(text, integer, text[], boolean) from public, anon, authenticated;
grant execute on function public.activate_daemon_custom_action(text, integer, text[], boolean) to service_role;
