import { NextRequest, NextResponse } from 'next/server'
import { requireDeckUser } from '@/lib/deck-auth'
import { createServiceClient } from '@/lib/supabase/service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DEFAULT_DAYS = 7
const MAX_DAYS = 90
// Same PostgREST silent-truncation hazard docs/deck/usage/route.ts already
// documents — paginated the same way, just a lower cap: mcp_connection_runs
// is a new table (PRP 05) with far less expected volume than years of
// conversation history.
const PAGE_SIZE = 1000
const HARD_CAP_ROWS = 10_000

interface RunRow {
  provider: string
  server_name: string
  connection_id: string | null
  tool_name: string
  status: string
  agent_id: string | null
}

export interface DeckMcpRunsResponse {
  totalCalls: number
  byStatus: Array<{ status: string; count: number }>
  byConnection: Array<{ connectionId: string | null; provider: string; serverName: string; count: number }>
  byTool: Array<{ toolName: string; provider: string; serverName: string; count: number }>
  byAgent: Array<{ agentId: string | null; count: number }>
  truncated: boolean
  /**
   * Every currently active connection (any provider), regardless of whether
   * it has logged a call in the `days` window — so a fresh Dapta/Composio
   * connection with zero traffic still shows up as "connected, no calls
   * yet" instead of vanishing until the first tool call. Independent of the
   * `byConnection` breakdown above, which is call-history-only and would
   * otherwise be the only source of connection identity on this page.
   */
  connections: Array<{ id: string; provider: string; displayName: string }>
}

// GET /api/deck/mcp-runs?days=7 — remote MCP call counts by
// provider/connection/tool/agent and status (dapta-mcp-integration PRP 05's
// "Deck usage: remote calls ... with counts and success/unknown/failure; no
// input/output drilldown"). Metadata only — this reads exactly the columns
// mcp_connection_runs stores, never a tool's actual input or output because
// the table itself never persists them.
export async function GET(request: NextRequest) {
  const { error } = await requireDeckUser()
  if (error) return error

  const daysParam = Number(request.nextUrl.searchParams.get('days') ?? DEFAULT_DAYS)
  const days = Number.isFinite(daysParam) ? Math.min(Math.max(1, daysParam), MAX_DAYS) : DEFAULT_DAYS
  const since = new Date(Date.now() - days * 86_400_000).toISOString()

  const supabase = createServiceClient()

  const { data: connectionRows, error: connectionsError } = await supabase
    .from('mcp_connections')
    .select('id, provider, display_name')
    .eq('is_active', true)
  if (connectionsError) return NextResponse.json({ error: 'query_failed' }, { status: 500 })
  const connections = (connectionRows ?? []).map((row) => ({
    id: row.id as string,
    provider: row.provider as string,
    displayName: row.display_name as string,
  }))

  const rows: RunRow[] = []
  let truncated = false
  for (let offset = 0; offset < HARD_CAP_ROWS; offset += PAGE_SIZE) {
    const { data, error: queryError } = await supabase
      .from('mcp_connection_runs')
      .select('provider, server_name, connection_id, tool_name, status, agent_id')
      .gte('created_at', since)
      .range(offset, offset + PAGE_SIZE - 1)
    if (queryError) return NextResponse.json({ error: 'query_failed' }, { status: 500 })
    if (!data || data.length === 0) break
    rows.push(...(data as RunRow[]))
    if (data.length < PAGE_SIZE) break
    if (offset + PAGE_SIZE >= HARD_CAP_ROWS) truncated = true
  }

  const byStatus = new Map<string, number>()
  const byConnection = new Map<string, { connectionId: string | null; provider: string; serverName: string; count: number }>()
  const byTool = new Map<string, { toolName: string; provider: string; serverName: string; count: number }>()
  const byAgent = new Map<string, number>()

  for (const row of rows) {
    byStatus.set(row.status, (byStatus.get(row.status) ?? 0) + 1)

    const connectionKey = row.connection_id ?? `${row.provider}:${row.server_name}`
    const connectionEntry = byConnection.get(connectionKey) ?? { connectionId: row.connection_id, provider: row.provider, serverName: row.server_name, count: 0 }
    connectionEntry.count += 1
    byConnection.set(connectionKey, connectionEntry)

    const toolKey = `${row.server_name}:${row.tool_name}`
    const toolEntry = byTool.get(toolKey) ?? { toolName: row.tool_name, provider: row.provider, serverName: row.server_name, count: 0 }
    toolEntry.count += 1
    byTool.set(toolKey, toolEntry)

    const agentKey = row.agent_id ?? '(none)'
    byAgent.set(agentKey, (byAgent.get(agentKey) ?? 0) + 1)
  }

  const response: DeckMcpRunsResponse = {
    totalCalls: rows.length,
    byStatus: [...byStatus.entries()].map(([status, count]) => ({ status, count })).sort((a, b) => b.count - a.count),
    byConnection: [...byConnection.values()].sort((a, b) => b.count - a.count),
    byTool: [...byTool.values()].sort((a, b) => b.count - a.count).slice(0, 20),
    byAgent: [...byAgent.entries()].map(([agentId, count]) => ({ agentId: agentId === '(none)' ? null : agentId, count })).sort((a, b) => b.count - a.count),
    truncated,
    connections,
  }
  return NextResponse.json(response)
}
