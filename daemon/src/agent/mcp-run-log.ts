import { randomUUID } from 'node:crypto'
import { mcFetch } from '../mc/client.js'
import { log } from '../log.js'
import type { RemoteToolMeta } from './remote-mcp.js'
import type { ActionActor } from './custom-actions.js'

/** Injection seam for tests only — every real caller uses the default `mcFetch`. Matches this codebase's established pattern (e.g. Dapta's `openDaptaClient`'s `transportFactory`) rather than reaching for module-level mocking. */
export type McFetcher = typeof mcFetch

/**
 * Rate-limit gate + metadata-only run log (dapta-mcp-integration PRP 05) —
 * the app is the source of truth (real Supabase rows, counted the same way
 * src/lib/custom-actions/execute.ts's `enforceRateLimit` already does for
 * custom actions), never a daemon-side mutable counter. `startMcpRun` is
 * awaited from `makeCanUseTool` (the last host-owned point before
 * execution, per this PRP's own instruction) — this IS the rate-limit
 * decision, so a network problem must fail OPEN (allow) rather than block
 * every remote tool call because the app had a transient blip; a genuine
 * 429 from the app is honored as the real decision, not treated as a
 * failure. `finishMcpRun` is fire-and-forget and never blocks a tool call —
 * see its own header for why every row lands as `status: 'unknown'` today.
 */

export interface McpRunContext {
  agentId: string
  chatSessionId: string | null
  source: 'agent' | 'cron'
  /** null when the turn carries no trusted actor (no actionContext) — the caller skips rate-limit/logging entirely rather than writing a row that can't satisfy the DB's actor-legality constraint. */
  actor: ActionActor | null
}

export interface McpRunStartResult {
  allowed: boolean
  invocationId: string | null
  limit?: number
  retryAfterMs?: number
}

const START_TIMEOUT_MS = 5_000

export async function startMcpRun(tool: RemoteToolMeta, ctx: McpRunContext, fetcher: McFetcher = mcFetch): Promise<McpRunStartResult> {
  if (!ctx.actor) {
    log.warn({ toolName: tool.toolName, serverName: tool.serverName }, 'sin actor confiable para el run log de MCP — se omite el rate limit y el registro de esta llamada')
    return { allowed: true, invocationId: null }
  }

  const invocationId = randomUUID()
  const res = await fetcher<{ allowed: boolean; limit?: number; retryAfterMs?: number }>('/api/openclaw/mcp-connections/runs/start', {
    method: 'POST',
    timeoutMs: START_TIMEOUT_MS,
    retries: 0,
    body: {
      invocationId,
      connectionId: tool.connectionId,
      provider: tool.provider,
      serverName: tool.serverName,
      toolName: tool.toolName,
      policy: tool.policy,
      source: ctx.source,
      actor: ctx.actor,
      agentId: ctx.agentId,
      chatSessionId: ctx.chatSessionId,
    },
  })

  if (res.status === 429) {
    return { allowed: false, invocationId: null, limit: res.body.limit, retryAfterMs: res.body.retryAfterMs }
  }
  if (!res.ok) {
    // App unreachable or erroring — fail open, this is not a rate-limit
    // decision, it's a logging outage.
    return { allowed: true, invocationId: null }
  }
  return { allowed: true, invocationId }
}

export interface McpRunFinishParams {
  status: 'ok' | 'error' | 'unknown'
  ok: boolean | null
  durationMs?: number
  errorCode?: string
}

/**
 * `status: 'unknown'` (ok stays null) is the only outcome ever written
 * today. The daemon's stream translator (translate.ts) currently has no
 * handling for the SDK's `user`-role tool_result messages — only for the
 * assistant's own tool_use block finishing, which just means "the model is
 * done writing this call's input," not "the call finished." Rather than
 * fabricate a success/failure signal this daemon cannot actually observe,
 * every remote MCP call is logged honestly as unknown-outcome — PRP 05's
 * own explicit fallback ("log a single completed/unknown outcome rather
 * than inventing success"). A future pass that adds real tool_result
 * correlation can start calling this with a genuine ok/error instead.
 */
export function finishMcpRun(invocationId: string | null, params: McpRunFinishParams, fetcher: McFetcher = mcFetch): void {
  if (!invocationId) return
  void fetcher('/api/openclaw/mcp-connections/runs/finish', {
    method: 'POST',
    retries: 0,
    body: { invocationId, ...params },
  }).catch(() => {})
}
