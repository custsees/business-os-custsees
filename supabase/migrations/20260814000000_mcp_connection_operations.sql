-- dapta-mcp-integration epic, PRP 05 — provider-neutral operations: metadata-
-- only run log (rate-limit source of truth), health-check state, and
-- tool-definition drift state. Supersedes the unimplemented
-- PRPs/epics/mcp-app-connections/06-operational-hardening.md's
-- composio_connection_runs proposal — one generic run table for every
-- provider, not a second parallel Dapta one.

begin;

-- ── Run log ──────────────────────────────────────────────────────────────
--
-- Mirrors public.daemon_custom_action_runs' shape/constraints (PRP 06 of the
-- custom-actions epic) — same actor legality rules, same pending/finalized
-- state machine. Metadata only: never a tool's input, output, preview token,
-- API key, URL, header, transcript, or prompt text. `connection_id` sets
-- null on delete rather than cascading — provider/server_name/tool_name
-- snapshots keep audit meaning even if the connection itself is later
-- removed, and a normal Remove only revokes the connection row, never wipes
-- its history.

create table if not exists public.mcp_connection_runs (
  id uuid primary key default gen_random_uuid(),
  invocation_id text not null unique,
  connection_id text references public.mcp_connections(id) on delete set null,
  provider text not null,
  server_name text not null,
  tool_name text not null,
  -- 'restricted' is deliberately excluded — a restricted tool is never
  -- mounted (PRP 04), so it can never generate a real call to log.
  policy text not null check (policy in ('safe_read', 'sensitive_read', 'preview', 'commit', 'direct_effect')),
  source text not null check (source in ('agent', 'cron')),
  actor_kind text not null check (actor_kind in ('user', 'channel', 'system')),
  actor_user_id uuid,
  actor_channel text,
  status text not null default 'pending' check (status in ('pending', 'ok', 'error', 'unknown')),
  ok boolean,
  duration_ms integer,
  error_code text,
  agent_id text,
  chat_session_id text,
  created_at timestamptz not null default now(),

  constraint mcp_connection_runs_duration_check check (
    duration_ms is null or duration_ms >= 0
  ),
  constraint mcp_connection_runs_actor_source_check check (
    (source = 'agent' and actor_kind = 'user' and actor_user_id is not null and actor_channel is null)
    or (source = 'agent' and actor_kind = 'channel' and actor_user_id is null and actor_channel = 'telegram')
    or (source = 'cron' and actor_kind = 'system' and actor_user_id is null and actor_channel is null)
  ),
  -- 'unknown' covers a call the daemon's stream translator could not
  -- correlate a real result for (see runs.ts's own header) — ok stays null,
  -- same as a still-pending row, but the status makes the distinction
  -- explicit rather than leaving a row stuck at 'pending' forever.
  constraint mcp_connection_runs_final_state_check check (
    (status = 'pending' and ok is null)
    or (status in ('ok', 'error') and ok is not null)
    or (status = 'unknown' and ok is null)
  )
);

alter table public.mcp_connection_runs enable row level security;

create index if not exists mcp_connection_runs_connection_created_idx
  on public.mcp_connection_runs (connection_id, created_at desc);

create index if not exists mcp_connection_runs_connection_tool_created_idx
  on public.mcp_connection_runs (connection_id, tool_name, created_at desc);

create index if not exists mcp_connection_runs_agent_created_idx
  on public.mcp_connection_runs (agent_id, created_at desc);

-- ── Health + drift state on mcp_connections ─────────────────────────────────
--
-- last_discovered_tools stores the per-tool {name, inputSchemaHash, policy}
-- array from the last successful discovery — catalog_fingerprint (PRP 01)
-- is the cheap aggregate short-circuit; this is the source of truth for
-- computing WHICH specific tool changed once the aggregate no longer
-- matches. configuration_review_required is the fail-closed flag PRP 05's
-- drift rules set when a selected tool's schema changes: the tool stays out
-- of the effective/mounted projection until an owner/admin explicitly saves
-- a reviewed configuration again (the existing configuration-save route
-- already recomputes allowed_tools/tool_policy_map from a fresh live
-- discovery, so a successful save is what clears this — no separate "ack"
-- action needed).

alter table public.mcp_connections
  add column if not exists consecutive_health_failures integer not null default 0
    check (consecutive_health_failures >= 0),
  add column if not exists last_health_check_at timestamptz,
  add column if not exists last_health_ok boolean,
  add column if not exists last_discovered_tools jsonb not null default '[]'::jsonb,
  add column if not exists configuration_review_required boolean not null default false;

commit;
