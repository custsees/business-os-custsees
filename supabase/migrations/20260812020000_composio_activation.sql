-- MCP App Connections epic, PRP 04 — action selection + per-connection MCP
-- minting.
--
-- Ground-truth deviation from this PRP's own file list: `definition_version`,
-- `session_id`, and the mcp_url_*/mcp_headers_* envelope columns already
-- exist on `composio_connections` — PRP 01's migration added them up front
-- (see that file's own "PRP 04" comments), anticipating this PRP's needs
-- instead of leaving them for it. The only thing actually missing is the
-- activation function itself.
--
-- Mirrors activate_daemon_custom_action() (20260809020000), not the later
-- bundle/idempotency version — this flow has no schedule and no generated
-- Skill, so the simpler shape is the right model. One addition beyond that
-- model: agent grants here are a full-replace set, not append-only. This is
-- the one place a connection's agent grants are managed (decision 6,
-- "explicit grants only"), so deselecting an agent in the actions modal must
-- actually revoke it — an append-only array would let a removed checkbox
-- silently leave the grant in place.

create or replace function public.activate_composio_connection(
  p_slug text,
  p_definition_version integer,
  p_allowed_tools text[],
  p_is_mutating_map jsonb,
  p_session_id text,
  p_mcp_url_ciphertext text,
  p_mcp_url_iv text,
  p_mcp_url_tag text,
  p_mcp_headers_ciphertext text,
  p_mcp_headers_iv text,
  p_mcp_headers_tag text,
  p_secret_key_version smallint,
  p_agent_ids text[],
  p_member_exposure_acknowledged boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  connection_row public.composio_connections%rowtype;
  normalized_agents text[];
  member_visible boolean := false;
begin
  select * into connection_row
  from public.composio_connections
  where id = p_slug
  for update;

  if not found then
    raise exception 'connection_not_found';
  end if;
  if connection_row.state <> 'connected' then
    raise exception 'connection_not_ready';
  end if;
  if connection_row.definition_version <> p_definition_version then
    raise exception 'definition_conflict';
  end if;

  select coalesce(array_agg(distinct id order by id), '{}'::text[])
  into normalized_agents
  from unnest(coalesce(p_agent_ids, '{}'::text[])) as id
  where id <> '';

  if cardinality(normalized_agents) = 0 then
    raise exception 'no_effective_grant';
  end if;

  select coalesce(bool_or(coalesce(visible_to_roles, '{}'::text[]) @> array['member']::text[]), false)
  into member_visible
  from public.agent_fleet_config
  where id = any(normalized_agents);
  if member_visible and not p_member_exposure_acknowledged then
    raise exception 'member_exposure_ack_required';
  end if;

  -- Full-replace grant semantics: drop the slug from any agent no longer
  -- selected, then add it to every agent that is.
  update public.agent_fleet_config
  set composio_connection_ids = array_remove(coalesce(composio_connection_ids, '{}'::text[]), p_slug)
  where coalesce(composio_connection_ids, '{}'::text[]) @> array[p_slug]::text[]
    and not (id = any(normalized_agents));

  update public.agent_fleet_config
  set composio_connection_ids = (
    select array_agg(distinct cid order by cid)
    from unnest(coalesce(composio_connection_ids, '{}'::text[]) || array[p_slug]) as cid
  )
  where id = any(normalized_agents);

  update public.composio_connections
  set allowed_tools = coalesce(p_allowed_tools, '{}'::text[]),
      is_mutating_map = coalesce(p_is_mutating_map, '{}'::jsonb),
      session_id = p_session_id,
      mcp_url_ciphertext = p_mcp_url_ciphertext,
      mcp_url_iv = p_mcp_url_iv,
      mcp_url_tag = p_mcp_url_tag,
      mcp_headers_ciphertext = p_mcp_headers_ciphertext,
      mcp_headers_iv = p_mcp_headers_iv,
      mcp_headers_tag = p_mcp_headers_tag,
      secret_key_version = coalesce(p_secret_key_version, secret_key_version),
      definition_version = definition_version + 1,
      is_active = true,
      activated_at = coalesce(activated_at, now())
  where id = p_slug;

  return jsonb_build_object(
    'slug', p_slug,
    'active', true,
    'agentIds', normalized_agents,
    'definitionVersion', connection_row.definition_version + 1
  );
end;
$$;

revoke all on function public.activate_composio_connection(text, integer, text[], jsonb, text, text, text, text, text, text, text, smallint, text[], boolean) from public, anon, authenticated;
grant execute on function public.activate_composio_connection(text, integer, text[], jsonb, text, text, text, text, text, text, text, smallint, text[], boolean) to service_role;
