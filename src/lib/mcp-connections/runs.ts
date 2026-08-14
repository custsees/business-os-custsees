import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { RuntimeActor } from '@/lib/custom-actions/schema'
import type { ToolPolicy } from './types'
import { DEFAULT_CONNECTION_LIMIT, directEffectSubLimit } from './rate-limit-policy'
import { aggregateToolUsage, type ConnectionToolUsage } from './tool-usage'

export { directEffectSubLimit } from './rate-limit-policy'
export type { ConnectionToolUsage } from './tool-usage'

/**
 * Metadata-only run log (dapta-mcp-integration PRP 05) — the rate limiter's
 * own source of truth (counts real rows, mirroring
 * src/lib/custom-actions/execute.ts's `enforceRateLimit`/`claimInvocation`
 * pair against `daemon_custom_action_runs`, not a separate mutable
 * in-memory counter) and the run history `mcp_connection_runs` persists.
 * Never writes a tool's input, output, preview token, header, URL, or
 * transcript — only the metadata columns the migration defines.
 */

const RATE_WINDOW_MS = 60 * 60_000

export interface McpRunStartParams {
  invocationId: string
  connectionId: string
  provider: string
  serverName: string
  toolName: string
  policy: ToolPolicy
  source: 'agent' | 'cron'
  actor: RuntimeActor['actor']
  agentId: string | null
  chatSessionId: string | null
}

export type McpRunStartResult =
  | { allowed: true }
  | { allowed: false; limit: number; retryAfterMs: number }

async function windowResetMs(supabase: SupabaseClient, connectionId: string, since: string, toolName?: string): Promise<number> {
  let query = supabase
    .from('mcp_connection_runs')
    .select('created_at')
    .eq('connection_id', connectionId)
    .gte('created_at', since)
    .order('created_at', { ascending: true })
    .limit(1)
  if (toolName) query = query.eq('tool_name', toolName)
  const { data } = await query
  const oldest = data?.[0]?.created_at as string | undefined
  if (!oldest) return RATE_WINDOW_MS
  return Math.max(0, new Date(oldest).getTime() + RATE_WINDOW_MS - Date.now())
}

/**
 * Rate-limit check + claim, in that order (a declined/denied call never
 * reaches here at all — only a call that already passed grant/policy checks
 * and is genuinely about to run consumes quota, per this PRP's own rule).
 * Idempotent on a duplicate `invocationId` (the daemon retrying a request
 * that actually landed): treated as already-allowed rather than a second
 * rate-limit consumption or a thrown error.
 */
export async function startMcpConnectionRun(supabase: SupabaseClient, params: McpRunStartParams): Promise<McpRunStartResult> {
  const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString()

  const { count, error } = await supabase
    .from('mcp_connection_runs')
    .select('id', { count: 'exact', head: true })
    .eq('connection_id', params.connectionId)
    .gte('created_at', since)
  if (error) throw error
  if ((count ?? 0) >= DEFAULT_CONNECTION_LIMIT) {
    return { allowed: false, limit: DEFAULT_CONNECTION_LIMIT, retryAfterMs: await windowResetMs(supabase, params.connectionId, since) }
  }

  if (params.policy === 'direct_effect') {
    const limit = directEffectSubLimit(params.provider, params.toolName)
    const { count: directCount, error: directError } = await supabase
      .from('mcp_connection_runs')
      .select('id', { count: 'exact', head: true })
      .eq('connection_id', params.connectionId)
      .eq('tool_name', params.toolName)
      .gte('created_at', since)
    if (directError) throw directError
    if ((directCount ?? 0) >= limit) {
      return { allowed: false, limit, retryAfterMs: await windowResetMs(supabase, params.connectionId, since, params.toolName) }
    }
  }

  const { error: insertError } = await supabase.from('mcp_connection_runs').insert({
    invocation_id: params.invocationId,
    connection_id: params.connectionId,
    provider: params.provider,
    server_name: params.serverName,
    tool_name: params.toolName,
    policy: params.policy,
    source: params.source,
    actor_kind: params.actor.kind,
    actor_user_id: params.actor.kind === 'user' ? params.actor.userId : null,
    actor_channel: params.actor.kind === 'channel' ? params.actor.channel : null,
    status: 'pending',
    agent_id: params.agentId,
    chat_session_id: params.chatSessionId,
  })
  if (insertError) {
    if (/unique|duplicate/i.test(insertError.message)) return { allowed: true }
    throw insertError
  }
  return { allowed: true }
}

export interface McpRunFinishParams {
  invocationId: string
  status: 'ok' | 'error' | 'unknown'
  ok: boolean | null
  durationMs?: number
  errorCode?: string
}

/**
 * `status: 'unknown'` (ok stays null) is a first-class, honest outcome, not
 * an error path — see daemon/src/agent/mcp-run-tracker.ts's own header for
 * why a trustworthy ok/fail signal isn't always available from the SDK's
 * message stream.
 */
export async function finalizeMcpConnectionRun(supabase: SupabaseClient, params: McpRunFinishParams): Promise<void> {
  const { error } = await supabase
    .from('mcp_connection_runs')
    .update({
      status: params.status,
      ok: params.ok,
      duration_ms: params.durationMs ?? null,
      error_code: params.errorCode ?? null,
    })
    .eq('invocation_id', params.invocationId)
  if (error) throw error
}

export interface ConnectionUsage {
  count: number
  limit: number
  resetsInMs: number
}

/** Current-hour usage for the connection configuration modal / Deck (PRP 05's "surface current-hour usage/limit"). */
export async function getConnectionUsage(supabase: SupabaseClient, connectionId: string): Promise<ConnectionUsage> {
  const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString()
  const { count, error } = await supabase
    .from('mcp_connection_runs')
    .select('id', { count: 'exact', head: true })
    .eq('connection_id', connectionId)
    .gte('created_at', since)
  if (error) throw error
  return { count: count ?? 0, limit: DEFAULT_CONNECTION_LIMIT, resetsInMs: await windowResetMs(supabase, connectionId, since) }
}

/**
 * All-time per-tool invocation count/last-used, for the Deck MCP inventory
 * projection (dapta-mcp-integration PRP 06) — mirrors how the daemon's own
 * `buildToolUsage()` aggregates transcript tool calls, just against this
 * table instead. `limit(5000)` matches the same "no pagination yet at this
 * scale" ceiling `/api/deck/overview` already applies to its own Supabase
 * reads. The actual aggregation (order-dependent — see its own header) lives
 * in tool-usage.ts, pure and independently tested.
 */
export async function getConnectionToolUsage(supabase: SupabaseClient, connectionId: string): Promise<Map<string, ConnectionToolUsage>> {
  const { data, error } = await supabase
    .from('mcp_connection_runs')
    .select('tool_name, created_at')
    .eq('connection_id', connectionId)
    .order('created_at', { ascending: false })
    .limit(5000)
  if (error) throw error
  return aggregateToolUsage((data ?? []) as { tool_name: string; created_at: string }[])
}
