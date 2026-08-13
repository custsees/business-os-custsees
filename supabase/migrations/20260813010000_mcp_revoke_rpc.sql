-- dapta-mcp-integration epic, PRP 02 — generic connection revoke.
--
-- Composio's own disconnect route (markConnectionRevoked, unchanged by this
-- migration) never strips agent grants on revoke — harmless there, because
-- computeEffectiveAllowedTools() already filters a granted slug against the
-- active connections catalog, so a stale grant on a revoked Composio
-- connection is silently ignored. PRP 02 asks for a stronger guarantee on
-- Dapta's DELETE specifically ("remove dapta from every agent's
-- mcp_connection_ids in the same RPC") — implemented here as a generic
-- function so a future provider's disconnect can reuse it rather than
-- reinventing the same transaction, without changing Composio's existing,
-- already-shipped disconnect behavior.

create or replace function public.revoke_mcp_connection(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  connection_row public.mcp_connections%rowtype;
begin
  select * into connection_row
  from public.mcp_connections
  where id = p_slug
  for update;

  if not found then
    raise exception 'connection_not_found';
  end if;

  update public.agent_fleet_config
  set mcp_connection_ids = array_remove(coalesce(mcp_connection_ids, '{}'::text[]), p_slug)
  where coalesce(mcp_connection_ids, '{}'::text[]) @> array[p_slug]::text[];

  update public.mcp_connections
  set state = 'revoked',
      is_active = false,
      allowed_tools = '{}'::text[],
      tool_policy_map = '{}'::jsonb,
      is_mutating_map = '{}'::jsonb,
      mcp_url_ciphertext = null,
      mcp_url_iv = null,
      mcp_url_tag = null,
      mcp_headers_ciphertext = null,
      mcp_headers_iv = null,
      mcp_headers_tag = null,
      definition_version = definition_version + 1
  where id = p_slug;

  return jsonb_build_object('slug', p_slug, 'revoked', true);
end;
$$;

revoke all on function public.revoke_mcp_connection(text) from public, anon, authenticated;
grant execute on function public.revoke_mcp_connection(text) to service_role;
