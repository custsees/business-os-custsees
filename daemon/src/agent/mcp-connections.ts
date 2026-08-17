import { z } from 'zod'
import { log } from '../log.js'
import { mcFetch } from '../mc/client.js'

/**
 * `GET /api/openclaw/mcp-connections` (app, dapta-mcp-integration PRP 01 —
 * was `/api/openclaw/composio-connections`, mcp-app-connections PRP 05) —
 * the fleet's active remote MCP connections, of any provider, with their
 * decrypted url/headers already resolved server-side. Fetch pattern copied
 * from custom-actions-config.ts; the disk-cache half of that file is
 * deliberately NOT copied — this module never touches `fs`. A generated MCP
 * url/headers pair is bearer-grade material (whoever holds it can call the
 * customer's real Gmail, or a Dapta workspace), so it may only ever exist in
 * process memory, never on disk. If the app is unreachable, remote
 * connections are simply absent for that turn and every agent degrades to
 * its internal tools — the same honest degradation an unset MEMORY_ROOT
 * already produces elsewhere, and a far safer failure mode than serving a
 * cached secret past the point the app could have revoked it.
 */

const toolPolicySchema = z.enum(['safe_read', 'sensitive_read', 'preview', 'commit', 'direct_effect', 'restricted'])

const remoteConnectionSchema = z.object({
  slug: z.string().min(1),
  provider: z.string().min(1),
  serverName: z.string().min(1),
  displayName: z.string().min(1),
  mcpUrl: z.string().min(1),
  mcpHeaders: z.record(z.string(), z.string()),
  allowedTools: z.array(z.string()),
  toolPolicyMap: z.record(z.string(), toolPolicySchema),
  definitionVersion: z.number(),
  // PRP 04: provider-configured per-tool-call ceiling. Optional so a daemon
  // that has already fetched a payload from an app instance mid-deploy
  // (before this field shipped app-side) degrades to remote-mcp.ts's own
  // default instead of dropping the whole row as malformed.
  timeoutMs: z.number().positive().optional(),
})

export type RemoteMcpConnection = z.infer<typeof remoteConnectionSchema>

const CACHE_TTL_MS = 60_000

interface CacheEntry {
  fetchedAt: number
  connections: RemoteMcpConnection[]
}

let cache: CacheEntry | null = null

async function fetchRemoteMcpConnections(): Promise<RemoteMcpConnection[] | null> {
  const res = await mcFetch<{ connections?: unknown[] }>('/api/openclaw/mcp-connections', { method: 'GET' })
  if (!res.ok || !Array.isArray(res.body.connections)) return null
  const connections: RemoteMcpConnection[] = []
  for (const raw of res.body.connections) {
    const parsed = remoteConnectionSchema.safeParse(raw)
    if (parsed.success) {
      connections.push(parsed.data)
    } else {
      log.warn('conexión MCP remota omitida por forma inválida')
    }
  }
  return connections
}

/**
 * Memory-only, ≈60s TTL. A cache miss that hits an unreachable app degrades
 * to whatever the last-known-good snapshot was (never disk) rather than an
 * empty list on a transient blip — but an app that has NEVER answered
 * successfully yet correctly returns empty, not stale-forever undefined
 * behavior.
 */
export async function getMcpConnections(): Promise<RemoteMcpConnection[]> {
  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) return cache.connections
  const fetched = await fetchRemoteMcpConnections()
  if (fetched === null) {
    if (cache) return cache.connections
    log.warn('app inalcanzable para conexiones MCP — se degrada a ninguna conexión remota por este turno')
    return []
  }
  cache = { fetchedAt: Date.now(), connections: fetched }
  return fetched
}

/** Forces the next getMcpConnections() call past the TTL — called from registry.reload() so a save is reflected on the very next turn, not up to 60s later. */
export function invalidateMcpConnectionsCache(): void {
  cache = null
}
