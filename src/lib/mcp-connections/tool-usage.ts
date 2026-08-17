/**
 * Pure aggregation for `mcp_connection_runs` rows into per-tool usage
 * (dapta-mcp-integration PRP 06). No `server-only` import, no Supabase
 * client — same "extract the zero-I/O decision logic into a sibling file"
 * seam PRP 05 established for drift/health/rate-limit-policy, so this stays
 * vitest-testable without tripping the transitive server-only throw.
 */

export interface ConnectionToolUsage {
  count: number
  lastUsedAt: string | null
}

/**
 * Rows must be ordered newest-first (`created_at desc`) — the first row seen
 * for a tool name sets `lastUsedAt`; every later row for that tool only
 * increments the count. An unordered or oldest-first input silently produces
 * the wrong `lastUsedAt` with no error, which is exactly what this file's
 * own tests guard against.
 */
export function aggregateToolUsage(rows: readonly { tool_name: string; created_at: string }[]): Map<string, ConnectionToolUsage> {
  const usage = new Map<string, ConnectionToolUsage>()
  for (const row of rows) {
    const entry = usage.get(row.tool_name)
    if (entry) entry.count += 1
    else usage.set(row.tool_name, { count: 1, lastUsedAt: row.created_at })
  }
  return usage
}
