import { z } from 'zod'
import { log } from '../log.js'
import { mcFetch } from '../mc/client.js'

/**
 * `GET /api/openclaw/composio-connections` (app, PRP 05) — the fleet's
 * active remote MCP connections, with their decrypted url/headers already
 * resolved server-side. Fetch pattern copied from custom-actions-config.ts;
 * the disk-cache half of that file is deliberately NOT copied — this module
 * never touches `fs`. A generated MCP url/headers pair is bearer-grade
 * material (whoever holds it can call the customer's real Gmail), so it may
 * only ever exist in process memory, never on disk (epic README containment
 * rule 2). If the app is unreachable, remote connections are simply absent
 * for that turn and every agent degrades to its internal tools — the same
 * honest degradation an unset MEMORY_ROOT already produces elsewhere, and a
 * far safer failure mode than serving a cached secret past the point the app
 * could have revoked it.
 */

const remoteConnectionSchema = z.object({
  slug: z.string().min(1),
  serverName: z.string().min(1),
  displayName: z.string().min(1),
  mcpUrl: z.string().min(1),
  mcpHeaders: z.record(z.string(), z.string()),
  allowedTools: z.array(z.string()),
  mutatingTools: z.array(z.string()),
  definitionVersion: z.number(),
})

export type RemoteComposioConnection = z.infer<typeof remoteConnectionSchema>

const CACHE_TTL_MS = 60_000

interface CacheEntry {
  fetchedAt: number
  connections: RemoteComposioConnection[]
}

let cache: CacheEntry | null = null

async function fetchRemoteComposioConnections(): Promise<RemoteComposioConnection[] | null> {
  const res = await mcFetch<{ connections?: unknown[] }>('/api/openclaw/composio-connections', { method: 'GET' })
  if (!res.ok || !Array.isArray(res.body.connections)) return null
  const connections: RemoteComposioConnection[] = []
  for (const raw of res.body.connections) {
    const parsed = remoteConnectionSchema.safeParse(raw)
    if (parsed.success) {
      connections.push(parsed.data)
    } else {
      log.warn('composio connection remota omitida por forma inválida')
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
export async function getComposioConnections(): Promise<RemoteComposioConnection[]> {
  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) return cache.connections
  const fetched = await fetchRemoteComposioConnections()
  if (fetched === null) {
    if (cache) return cache.connections
    log.warn('app inalcanzable para conexiones Composio — se degrada a ninguna conexión remota por este turno')
    return []
  }
  cache = { fetchedAt: Date.now(), connections: fetched }
  return fetched
}

/** Forces the next getComposioConnections() call past the TTL — called from registry.reload() so a PRP 04 save is reflected on the very next turn, not up to 60s later. */
export function invalidateComposioConnectionsCache(): void {
  cache = null
}
