-- agent-mcp-equipment epic, PRP 02 — un-equip one agent from one connection.
--
-- equip_agent_mcp_connection (dapta-mcp-integration PRP 06, extended by this
-- epic's PRP 01) only ever ADDS p_slug to an agent's mcp_connection_ids —
-- there was no RPC for the inverse. The equipment picker's PUT route needs
-- to express a full desired state (some connections added/narrowed, some
-- removed entirely), and activate_mcp_connection's full-replace is the
-- wrong tool for a single-agent edit: it requires re-specifying every
-- other agent's grant on that connection in the same call, which a
-- one-agent equipment screen has no business touching.
--
-- Named distinctly from the pre-existing revoke_mcp_connection (PRP 02 of
-- dapta-mcp-integration), which revokes a connection workspace-wide for
-- every agent — this removes exactly one agent's grant on exactly one
-- connection, nothing else.

begin;

create or replace function public.revoke_agent_mcp_connection_grant(
  p_agent_id text,
  p_slug text,
  p_definition_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  connection_row public.mcp_connections%rowtype;
  agent_row public.agent_fleet_config%rowtype;
begin
  select * into connection_row
  from public.mcp_connections
  where id = p_slug
  for update;

  if not found then
    raise exception 'connection_not_found';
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

  update public.agent_fleet_config
  set mcp_connection_ids = array_remove(coalesce(mcp_connection_ids, '{}'::text[]), p_slug),
      mcp_tool_grants = coalesce(mcp_tool_grants, '{}'::jsonb) - p_slug
  where id = p_agent_id;

  -- Same version-lock discipline as equip_agent_mcp_connection's own
  -- comment explains: bumping this even though allowed_tools/
  -- tool_policy_map are untouched is what makes a concurrent full-replace
  -- save fail definition_conflict instead of silently re-adding the grant
  -- this call just removed.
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

revoke all on function public.revoke_agent_mcp_connection_grant(text, text, integer) from public, anon, authenticated;
grant execute on function public.revoke_agent_mcp_connection_grant(text, text, integer) to service_role;

commit;
