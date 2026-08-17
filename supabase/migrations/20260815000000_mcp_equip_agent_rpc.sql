-- dapta-mcp-integration epic, PRP 06 — the Blueprint hire/review flow's
-- "Equip this agent" action needs an add-one grant mutation distinct from
-- activate_mcp_connection's full-replace semantics (PRP 01): equipping one
-- more agent from the review screen must never silently drop every other
-- agent's grant, which is exactly what re-calling the full-replace RPC with
-- only this agent's id would do.

begin;

create or replace function public.equip_agent_mcp_connection(
  p_agent_id text,
  p_slug text,
  p_definition_version integer,
  p_member_exposure_acknowledged boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  connection_row public.mcp_connections%rowtype;
  agent_row public.agent_fleet_config%rowtype;
  member_visible boolean;
begin
  select * into connection_row
  from public.mcp_connections
  where id = p_slug
  for update;

  if not found then
    raise exception 'connection_not_found';
  end if;
  if connection_row.state <> 'connected' or not connection_row.is_active then
    raise exception 'connection_not_ready';
  end if;
  if connection_row.definition_version <> p_definition_version then
    raise exception 'definition_conflict';
  end if;

  select * into agent_row
  from public.agent_fleet_config
  where id = p_agent_id
  for update;

  if not found then
    raise exception 'agent_not_found';
  end if;

  -- A hire draft (is_active: false) can be equipped — the daemon ignores
  -- inactive agents, and the owner activates it later from the same review
  -- screen (agent-blueprint-hiring-flow PRP 02). No is_active check here.

  member_visible := coalesce(agent_row.visible_to_roles, '{}'::text[]) @> array['member']::text[];
  if member_visible and not p_member_exposure_acknowledged then
    raise exception 'member_exposure_ack_required';
  end if;

  update public.agent_fleet_config
  set mcp_connection_ids = (
    select array_agg(distinct cid order by cid)
    from unnest(coalesce(mcp_connection_ids, '{}'::text[]) || array[p_slug]) as cid
  )
  where id = p_agent_id;

  -- Bumping definition_version even though this call never touches
  -- allowed_tools/tool_policy_map is deliberate: it is what makes the
  -- version check above a real optimistic lock across BOTH mutation paths.
  -- Without this, a stale full-replace save (read before this equip call,
  -- submitted after) would carry the connection's still-current version and
  -- silently drop the agent this call just added, instead of failing
  -- definition_conflict the way it must (PRP 06: "concurrent connection-
  -- modal full replace versus add-one equip is protected by version
  -- conflict rather than last-write data loss").
  update public.mcp_connections
  set definition_version = definition_version + 1
  where id = p_slug;

  return jsonb_build_object(
    'slug', p_slug,
    'agentId', p_agent_id,
    'definitionVersion', connection_row.definition_version + 1
  );
end;
$$;

revoke all on function public.equip_agent_mcp_connection(text, text, integer, boolean) from public, anon, authenticated;
grant execute on function public.equip_agent_mcp_connection(text, text, integer, boolean) to service_role;

commit;
