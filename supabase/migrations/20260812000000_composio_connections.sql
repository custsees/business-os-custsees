-- MCP App Connections epic, PRP 01 — Composio backbone.
--
-- Supabase is authoritative for installation-wide app connections: which
-- toolkits are connected, their encrypted Composio session MCP endpoint
-- (url + headers — see PRPs/epics/mcp-app-connections/README.md's
-- "Correction (2026-08-12)" for why this is a session, not the deprecated
-- composio.mcp.* server), which actions are enabled, and which agents are
-- granted. The daemon never persists any of this to disk (PRP 05).

-- Singleton row holding this installation's Composio user id. Composio scopes
-- connected accounts and sessions by userId; decision 3 (installation-wide,
-- not per-user) makes this exactly one stable value per installation, so it
-- is generated once here rather than configured by hand at setup time.
create table if not exists public.composio_installation (
  id boolean primary key default true check (id),
  composio_user_id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);

insert into public.composio_installation (id)
values (true)
on conflict (id) do nothing;

create table if not exists public.composio_connections (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{0,59}$'),
  display_name text not null check (char_length(trim(display_name)) between 1 and 120),

  auth_config_id text,
  connected_account_id text,
  state text not null default 'pending'
    check (state in ('pending', 'connected', 'failed', 'expired', 'revoked')),
  last_error_code text,

  -- Short-lived CSRF-equivalent for the hosted-auth return trip (PRP 03).
  -- Cleared once the callback consumes it; a stale/expired token is treated
  -- as invalid, not silently reused.
  state_token text,
  state_token_expires_at timestamptz,

  -- Composio tool router session id (sessions.create()'s return — PRP 04).
  -- Named session_id, not mcp_config_id: this epic originally assumed the
  -- deprecated composio.mcp.create()/generate() pair, corrected before
  -- implementation started once the installed SDK's own docs flagged that
  -- class as backwards-compat-only. See the epic README's correction note.
  session_id text,

  -- session.mcp.url and session.mcp.headers, encrypted separately (both are
  -- bearer-grade material — session.mcp.headers already carries whatever
  -- auth Composio's hosted endpoint needs, so nothing else may store either
  -- in plaintext). Same AES-256-GCM envelope shape as daemon_custom_actions.
  mcp_url_ciphertext text,
  mcp_url_iv text,
  mcp_url_tag text,
  mcp_headers_ciphertext text,
  mcp_headers_iv text,
  mcp_headers_tag text,
  secret_key_version smallint not null default 1 check (secret_key_version > 0),

  -- The screenshot-4 toggles. is_mutating_map persists PRP 01's isMutating
  -- classification at save time (tool name -> boolean) so PRP 05's daemon
  -- confirmation gate (decision 12) never recomputes a security-relevant
  -- classification from a second source of truth.
  allowed_tools text[] not null default '{}',
  is_mutating_map jsonb not null default '{}'::jsonb,

  is_active boolean not null default false,
  activated_at timestamptz,
  definition_version integer not null default 1 check (definition_version > 0),

  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint composio_connections_mcp_url_envelope_check check (
    (mcp_url_ciphertext is null and mcp_url_iv is null and mcp_url_tag is null)
    or (mcp_url_ciphertext is not null and mcp_url_iv is not null and mcp_url_tag is not null)
  ),
  constraint composio_connections_mcp_headers_envelope_check check (
    (mcp_headers_ciphertext is null and mcp_headers_iv is null and mcp_headers_tag is null)
    or (mcp_headers_ciphertext is not null and mcp_headers_iv is not null and mcp_headers_tag is not null)
  ),
  constraint composio_connections_active_requires_connected_check check (
    not is_active or state = 'connected'
  )
);

-- Decision 6: explicit per-agent grants only, never tools:null inheritance.
-- Nullable, no backfill — same carry-over idiom as custom_action_ids,
-- blueprint_ids, and agent_fleet_config.mode. Every existing .select(...)
-- against agent_fleet_config must be updated to include this column in the
-- SAME commit (see daemon/README.md's note on the bug this has caused twice
-- before, and PRP 05's verification plan, which greps for it).
alter table public.agent_fleet_config
  add column if not exists composio_connection_ids text[];

comment on column public.agent_fleet_config.composio_connection_ids is
  'Composio connection ids (composio_connections.id) this agent is explicitly granted. NULL/empty = no remote app access, including for agents with an unrestricted internal tool scope. See PRPs/epics/mcp-app-connections/README.md decision 6.';

alter table public.composio_connections enable row level security;
alter table public.composio_installation enable row level security;

create index if not exists composio_connections_active_idx
  on public.composio_connections (is_active)
  where is_active = true;

drop trigger if exists set_composio_connections_updated_at on public.composio_connections;
create trigger set_composio_connections_updated_at
  before update on public.composio_connections
  for each row execute function public.set_updated_at();
