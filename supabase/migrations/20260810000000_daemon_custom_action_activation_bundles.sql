-- Atomic, idempotent database-owned portion of a Connected Action activation.
-- Scheduler state remains daemon-owned; this function never stores a cron
-- expression or enables a recurring effect.

create table if not exists public.daemon_custom_action_activations (
  action_id text not null references public.daemon_custom_actions(id) on delete cascade,
  idempotency_key uuid not null,
  plan_hash text not null,
  database_result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (action_id, idempotency_key)
);

alter table public.daemon_custom_action_activations enable row level security;

create or replace function public.activate_daemon_custom_action_bundle(
  p_action_id text,
  p_definition_version integer,
  p_direct_agent_ids text[],
  p_member_exposure_acknowledged boolean,
  p_generated_skill jsonb,
  p_origin_job_id text,
  p_origin_catalog text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  action_row public.daemon_custom_actions%rowtype;
  existing_activation public.daemon_custom_action_activations%rowtype;
  normalized_direct text[];
  normalized_equip text[] := '{}'::text[];
  normalized_static_tools text[] := '{}'::text[];
  effective_agent_ids text[];
  member_visible boolean := false;
  active_count integer := 0;
  v_generated_skill_id text;
  v_generated_skill_name text;
  v_generated_skill_description text;
  v_generated_skill_category text;
  v_generated_skill_prompt text;
  plan_hash text;
  result jsonb;
begin
  select coalesce(array_agg(distinct id order by id), '{}'::text[])
  into normalized_direct
  from unnest(coalesce(p_direct_agent_ids, '{}'::text[])) as id
  where id <> '';

  if p_generated_skill is not null then
    if jsonb_typeof(p_generated_skill) <> 'object' then
      raise exception 'invalid_generated_skill';
    end if;
    v_generated_skill_id := nullif(p_generated_skill ->> 'id', '');
    v_generated_skill_name := nullif(p_generated_skill ->> 'name', '');
    v_generated_skill_description := nullif(p_generated_skill ->> 'description', '');
    v_generated_skill_category := nullif(p_generated_skill ->> 'category', '');
    v_generated_skill_prompt := coalesce(p_generated_skill ->> 'prompt', '');
    if v_generated_skill_id is null or v_generated_skill_id !~ '^[a-z][a-z0-9-]{0,59}$'
      or v_generated_skill_name is null or char_length(v_generated_skill_name) > 120
      or char_length(v_generated_skill_prompt) > 20000 then
      raise exception 'invalid_generated_skill';
    end if;
    if jsonb_typeof(coalesce(p_generated_skill -> 'equipAgentIds', '[]'::jsonb)) <> 'array'
      or jsonb_typeof(coalesce(p_generated_skill -> 'staticToolIds', '[]'::jsonb)) <> 'array' then
      raise exception 'invalid_generated_skill';
    end if;
    select coalesce(array_agg(distinct id order by id), '{}'::text[])
    into normalized_equip
    from jsonb_array_elements_text(coalesce(p_generated_skill -> 'equipAgentIds', '[]'::jsonb)) as id
    where id <> '';
    select coalesce(array_agg(distinct id order by id), '{}'::text[])
    into normalized_static_tools
    from jsonb_array_elements_text(coalesce(p_generated_skill -> 'staticToolIds', '[]'::jsonb)) as id
    where id <> '';
  end if;

  select coalesce(array_agg(distinct id order by id), '{}'::text[])
  into effective_agent_ids
  from unnest(normalized_direct || normalized_equip) as id;
  if cardinality(effective_agent_ids) = 0 then
    raise exception 'no_effective_grant';
  end if;

  plan_hash := md5(jsonb_build_object(
    'definitionVersion', p_definition_version,
    'directAgentIds', normalized_direct,
    'generatedSkill', p_generated_skill,
    'originJobId', p_origin_job_id,
    'originCatalog', p_origin_catalog
  )::text);

  -- The Action row lock serializes concurrent activation/retry calls for the
  -- same Action before checking or creating the idempotency record.
  select * into action_row from public.daemon_custom_actions
  where id = p_action_id for update;
  if not found then raise exception 'action_not_found'; end if;

  select * into existing_activation from public.daemon_custom_action_activations
  where action_id = p_action_id and idempotency_key = p_idempotency_key for update;
  if found then
    if existing_activation.plan_hash <> plan_hash then
      raise exception 'activation_idempotency_conflict';
    end if;
    return existing_activation.database_result;
  end if;

  if action_row.connection_revoked_at is not null then raise exception 'connection_revoked'; end if;
  if action_row.definition_version <> p_definition_version then raise exception 'definition_conflict'; end if;
  if action_row.endpoint_ciphertext is null or action_row.last_test_ok is not true
    or action_row.last_tested_version is distinct from action_row.definition_version then
    raise exception 'current_test_required';
  end if;

  select count(*), coalesce(bool_or(coalesce(visible_to_roles, '{}'::text[]) @> array['member']::text[]), false)
  into active_count, member_visible
  from public.agent_fleet_config
  where id = any(effective_agent_ids) and is_active = true;
  if active_count <> cardinality(effective_agent_ids) then raise exception 'agent_not_found'; end if;
  if member_visible and not p_member_exposure_acknowledged then raise exception 'member_exposure_ack_required'; end if;

  if v_generated_skill_id is not null then
    perform 1 from public.daemon_skills where id = v_generated_skill_id for update;
    if found then
      if not exists (select 1 from public.daemon_skills where id = v_generated_skill_id and tools @> array[p_action_id]::text[]) then
        raise exception 'generated_skill_conflict';
      end if;
    else
      insert into public.daemon_skills (id, name, description, category, tools, prompt, is_active)
      values (
        v_generated_skill_id, v_generated_skill_name, v_generated_skill_description, v_generated_skill_category,
        (select array_agg(distinct id order by id) from unnest(normalized_static_tools || array[p_action_id]) as id),
        v_generated_skill_prompt, true
      );
    end if;
    update public.agent_fleet_config
    set skills = (select array_agg(distinct id order by id) from unnest(coalesce(skills, '{}'::text[]) || array[v_generated_skill_id]) as id)
    where id = any(normalized_equip);
  end if;

  if cardinality(normalized_direct) > 0 then
    update public.agent_fleet_config
    set custom_action_ids = (select array_agg(distinct id order by id) from unnest(coalesce(custom_action_ids, '{}'::text[]) || array[p_action_id]) as id)
    where id = any(normalized_direct);
  end if;

  update public.daemon_custom_actions
  set is_active = true,
      activated_at = coalesce(activated_at, now()),
      generated_skill_id = coalesce(v_generated_skill_id, daemon_custom_actions.generated_skill_id),
      origin_job_id = coalesce(p_origin_job_id, daemon_custom_actions.origin_job_id)
  where id = p_action_id;

  if p_origin_job_id is not null then
    insert into public.autonomy_job_state (job_id, status, linked_kind, linked_ref, linked_label, self_reported, catalog)
    values (p_origin_job_id, 'not_started', 'tool', p_action_id, action_row.name, false, coalesce(p_origin_catalog, 'business'))
    on conflict (job_id) do update set
      linked_kind = excluded.linked_kind,
      linked_ref = excluded.linked_ref,
      linked_label = excluded.linked_label,
      self_reported = false,
      updated_at = now();
  end if;

  result := jsonb_build_object(
    'actionId', p_action_id,
    'active', true,
    'skillId', v_generated_skill_id,
    'agentIds', effective_agent_ids,
    'jobEvidenceLinked', p_origin_job_id is not null
  );
  insert into public.daemon_custom_action_activations (action_id, idempotency_key, plan_hash, database_result)
  values (p_action_id, p_idempotency_key, plan_hash, result);
  return result;
end;
$$;

revoke all on function public.activate_daemon_custom_action_bundle(text, integer, text[], boolean, jsonb, text, text, uuid) from public, anon, authenticated;
grant execute on function public.activate_daemon_custom_action_bundle(text, integer, text[], boolean, jsonb, text, text, uuid) to service_role;
