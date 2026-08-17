-- agent-mcp-equipment epic, PRP 01 — per-agent MCP tool grants.
--
-- Today agent_fleet_config.mcp_connection_ids is an all-or-nothing slug
-- grant: an agent holding a connection gets every tool
-- mcp_connections.allowed_tools enables workspace-wide
-- (daemon/src/agent/remote-mcp.ts flat-maps the whole list for every
-- granted agent). Two agents can never hold one connection with different
-- powers. mcp_tool_grants closes that gap.
--
-- Nullable, no backfill — same carry-over idiom as agent_fleet_config.mode
-- and blueprint_ids: a key absent from the jsonb map means "every tool the
-- workspace currently enables", so every row and every existing caller of
-- equip_agent_mcp_connection keeps behaving exactly as it does today.

begin;

alter table public.agent_fleet_config
  add column if not exists mcp_tool_grants jsonb;

comment on column public.agent_fleet_config.mcp_tool_grants is
  'connection slug -> granted tool names for this agent. A slug absent from '
  'this map (or the whole column null) means "every tool the connection '
  'currently has enabled" — the workspace list is always the ceiling '
  '(effectiveToolsForAgent intersects, never expands). An explicit empty '
  'array means "no tools from this connection", distinct from absent.';

-- Replace equip_agent_mcp_connection with a 5-parameter version. Adding
-- p_tool_grant as a new final parameter with a default would create a
-- second overload if the old 4-parameter function stayed around — drop it
-- explicitly in the same transaction, same discipline dapta-mcp-integration
-- PRP 01 used when it cut over activate_composio_connection ("do not keep
-- two writable activation paths").
drop function if exists public.equip_agent_mcp_connection(text, text, integer, boolean);

create or replace function public.equip_agent_mcp_connection(
  p_agent_id text,
  p_slug text,
  p_definition_version integer,
  p_member_exposure_acknowledged boolean default false,
  p_tool_grant text[] default null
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
  normalized_grant text[];
  unenabled_tool text;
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

  -- p_tool_grant is validated and normalized before any write, so a
  -- rejected call leaves both rows untouched.
  if p_tool_grant is not null then
    select coalesce(array_agg(distinct t order by t), '{}'::text[])
    into normalized_grant
    from unnest(p_tool_grant) as t
    where t <> '';

    select t into unenabled_tool
    from unnest(normalized_grant) as t
    where not (coalesce(connection_row.allowed_tools, '{}'::text[]) @> array[t]);
    if unenabled_tool is not null then
      raise exception 'tool_not_enabled';
    end if;
  end if;

  update public.agent_fleet_config
  set mcp_connection_ids = (
    select array_agg(distinct cid order by cid)
    from unnest(coalesce(mcp_connection_ids, '{}'::text[]) || array[p_slug]) as cid
  ),
  -- Only touch mcp_tool_grants when a grant was actually passed — a null
  -- p_tool_grant writes no key, preserving "absent means every tool" for
  -- every existing caller (PRP 06's hire/review "Equip this agent" action
  -- calls this RPC without a fifth argument and must keep working
  -- unchanged). A non-null grant, including an explicit empty array,
  -- replaces just this slug's entry via jsonb_set — every other
  -- connection's grant on this agent is untouched.
  mcp_tool_grants = case
    when p_tool_grant is null then mcp_tool_grants
    else jsonb_set(coalesce(mcp_tool_grants, '{}'::jsonb), array[p_slug], to_jsonb(normalized_grant), true)
  end
  where id = p_agent_id;

  -- Bumping definition_version even though this call may never touch
  -- allowed_tools/tool_policy_map is deliberate: it is what makes the
  -- version check above a real optimistic lock across every mutation path
  -- (activate_mcp_connection's full-replace, and this RPC's add-one-agent
  -- / narrow-one-agent's-tools). Without it, a stale full-replace save
  -- (read before this call, submitted after) would carry the connection's
  -- still-current version and silently drop what this call just wrote.
  update public.mcp_connections
  set definition_version = definition_version + 1
  where id = p_slug;

  return jsonb_build_object(
    'slug', p_slug,
    'agentId', p_agent_id,
    'toolGrant', normalized_grant,
    'definitionVersion', connection_row.definition_version + 1
  );
end;
$$;

revoke all on function public.equip_agent_mcp_connection(text, text, integer, boolean, text[]) from public, anon, authenticated;
grant execute on function public.equip_agent_mcp_connection(text, text, integer, boolean, text[]) to service_role;

commit;
