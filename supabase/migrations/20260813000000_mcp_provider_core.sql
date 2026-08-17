-- dapta-mcp-integration epic, PRP 01 — provider-neutral MCP connection core.
--
-- Preservation migration, not a rewrite (see PRPs/epics/dapta-mcp-integration/
-- 01-provider-neutral-connection-core.md). Every existing composio_connections
-- row, its id, and every agent_fleet_config grant survive unchanged in shape —
-- only the table/column names and the addition of generic provider fields are
-- new. This is the first schema rename this repo has run against a live
-- installation; the app must be redeployed together with this migration
-- (old app code selects composio_connection_ids, which no longer exists after
-- this transaction commits).

begin;

-- ── Rename table + grant column, preserving every row/id/array value ───────

alter table public.composio_connections rename to mcp_connections;

alter table public.agent_fleet_config
  rename column composio_connection_ids to mcp_connection_ids;

comment on column public.agent_fleet_config.mcp_connection_ids is
  'MCP connection ids (mcp_connections.id, any provider) this agent is explicitly granted. NULL/empty = no remote app access, including for agents with an unrestricted internal tool scope. See PRPs/epics/dapta-mcp-integration/README.md decision 2 and the superseded PRPs/epics/mcp-app-connections/README.md decision 6.';

-- Rename the active-connections index and the updated_at trigger so future
-- diagnostics read against the product concept, not the first provider's name
-- ("rename where practical", PRP 01). Constraint names are left as
-- composio_connections_* — Postgres does not let a plain ALTER TABLE rename
-- carry constraint names along automatically, and renaming six check
-- constraints by hand for a cosmetic-only gain is not worth the diff on a
-- migration whose real risk is the data, not the labels.

alter index if exists composio_connections_active_idx
  rename to mcp_connections_active_idx;

alter trigger set_composio_connections_updated_at on public.mcp_connections
  rename to set_mcp_connections_updated_at;

-- ── Add generic provider fields ─────────────────────────────────────────────

alter table public.mcp_connections
  add column if not exists provider text not null default 'composio'
    check (provider ~ '^[a-z][a-z0-9_]{0,59}$'),
  add column if not exists provider_connection_key text,
  add column if not exists server_name text,
  add column if not exists provider_metadata jsonb not null default '{}'::jsonb,
  add column if not exists tool_policy_map jsonb not null default '{}'::jsonb,
  add column if not exists catalog_fingerprint text,
  add column if not exists last_discovered_at timestamptz;

-- Backfill from the only value that ever existed: the connection's own id
-- doubled as both the Composio toolkit slug (provider-local identity) and the
-- MCP server name prefix (mcp__<id>__<tool>) before this PRP split those into
-- two explicit columns. Every migrated row's provider stays the column
-- default ('composio') set above.
update public.mcp_connections
set provider_connection_key = coalesce(provider_connection_key, id),
    server_name = coalesce(server_name, id);

alter table public.mcp_connections
  alter column provider_connection_key set not null,
  alter column server_name set not null;

alter table public.mcp_connections
  add constraint mcp_connections_provider_key_unique unique (provider, provider_connection_key),
  add constraint mcp_connections_server_name_unique unique (server_name);

-- Backfill the six-state policy vocabulary (dapta-mcp-integration decision 9)
-- from the boolean is_mutating_map every existing row already has: false ->
-- safe_read, true -> direct_effect. Composio never needed preview/commit —
-- its actions are either reads or direct writes — so this pair is a faithful,
-- lossless translation, not an approximation. is_mutating_map itself is left
-- in place: the daemon's approval gate still reads it until
-- dapta-mcp-integration PRP 04 switches that reader to tool_policy_map (PRP
-- 01's own "cannot be removed until every reader has switched").
update public.mcp_connections
set tool_policy_map = (
  select coalesce(
    jsonb_object_agg(
      key,
      case when (value)::boolean then '"direct_effect"'::jsonb else '"safe_read"'::jsonb end
    ),
    '{}'::jsonb
  )
  from jsonb_each(coalesce(is_mutating_map, '{}'::jsonb))
)
where tool_policy_map = '{}'::jsonb;

comment on column public.mcp_connections.provider is
  'Provider adapter id (composio, dapta, ...) — see src/lib/mcp-connections/provider.ts. Not a closed enum: a new provider is a new registered adapter, not a migration.';
comment on column public.mcp_connections.provider_connection_key is
  'Provider-local identity: the Composio toolkit slug for a migrated row, the literal "workspace" for Dapta (decision 4, one workspace per installation). Unique per provider.';
comment on column public.mcp_connections.server_name is
  'Stable MCP server name prefix (mcp__<server_name>__<tool>). Globally unique across every provider so qualified tool names never collide.';
comment on column public.mcp_connections.provider_metadata is
  'Opaque non-secret provider state (e.g. Composio auth_config_id is NOT stored here — it has its own column; this is for genuinely provider-private bookkeeping that is not bearer-grade material). Must never hold tokens, keys, endpoint headers, or OAuth credentials.';
comment on column public.mcp_connections.tool_policy_map is
  'Tool id -> policy (safe_read | sensitive_read | preview | commit | direct_effect | restricted). Authoritative generic risk classification; see dapta-mcp-integration/README.md decision 9.';

-- ── Generic activation RPC ───────────────────────────────────────────────────
--
-- Mirrors activate_composio_connection exactly (row lock, definition_conflict,
-- connected-state requirement, nonempty explicit grants, member-exposure
-- acknowledgement, full-replace grant semantics, one transaction) with two
-- differences: it operates on the renamed table/column, and it takes
-- p_tool_policy_map instead of p_is_mutating_map — is_mutating_map is derived
-- from it here (commit/direct_effect -> mutating, everything else -> not),
-- so callers have exactly one classification to compute, not two kept in
-- sync by hand. server_name/provider are not parameters: they are set at
-- connection creation and immutable at activation time.

create or replace function public.activate_mcp_connection(
  p_slug text,
  p_definition_version integer,
  p_allowed_tools text[],
  p_tool_policy_map jsonb,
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
  connection_row public.mcp_connections%rowtype;
  normalized_agents text[];
  member_visible boolean := false;
  normalized_policy_map jsonb;
  derived_mutating_map jsonb;
  unpoliced_tool text;
  restricted_tool text;
  invalid_policy text;
begin
  select * into connection_row
  from public.mcp_connections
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

  normalized_policy_map := coalesce(p_tool_policy_map, '{}'::jsonb);

  -- Every allowed tool must carry exactly one policy, and it must be one of
  -- the six known values.
  select t into unpoliced_tool
  from unnest(coalesce(p_allowed_tools, '{}'::text[])) as t
  where not (normalized_policy_map ? t);
  if unpoliced_tool is not null then
    raise exception 'unpolicied_tool';
  end if;

  select key into invalid_policy
  from jsonb_each_text(normalized_policy_map)
  where value not in ('safe_read', 'sensitive_read', 'preview', 'commit', 'direct_effect', 'restricted');
  if invalid_policy is not null then
    raise exception 'invalid_policy';
  end if;

  -- restricted tools can never be granted, however they got into allowed_tools.
  select t into restricted_tool
  from unnest(coalesce(p_allowed_tools, '{}'::text[])) as t
  where normalized_policy_map ->> t = 'restricted';
  if restricted_tool is not null then
    raise exception 'restricted_tool_not_allowed';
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
  set mcp_connection_ids = array_remove(coalesce(mcp_connection_ids, '{}'::text[]), p_slug)
  where coalesce(mcp_connection_ids, '{}'::text[]) @> array[p_slug]::text[]
    and not (id = any(normalized_agents));

  update public.agent_fleet_config
  set mcp_connection_ids = (
    select array_agg(distinct cid order by cid)
    from unnest(coalesce(mcp_connection_ids, '{}'::text[]) || array[p_slug]) as cid
  )
  where id = any(normalized_agents);

  select coalesce(
    jsonb_object_agg(key, to_jsonb(value in ('commit', 'direct_effect', 'restricted'))),
    '{}'::jsonb
  )
  into derived_mutating_map
  from jsonb_each_text(normalized_policy_map);

  update public.mcp_connections
  set allowed_tools = coalesce(p_allowed_tools, '{}'::text[]),
      tool_policy_map = normalized_policy_map,
      is_mutating_map = derived_mutating_map,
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

revoke all on function public.activate_mcp_connection(text, integer, text[], jsonb, text, text, text, text, text, text, text, smallint, text[], boolean) from public, anon, authenticated;
grant execute on function public.activate_mcp_connection(text, integer, text[], jsonb, text, text, text, text, text, text, text, smallint, text[], boolean) to service_role;

-- Drop the old activation path in the same transaction as the new one's
-- creation — PRP 01: "do not keep two writable activation paths." The app's
-- action-save route is cut over to activate_mcp_connection in this same
-- implementation phase (src/lib/mcp-connections/repository.ts).
drop function if exists public.activate_composio_connection(text, integer, text[], jsonb, text, text, text, text, text, text, text, smallint, text[], boolean);

commit;
