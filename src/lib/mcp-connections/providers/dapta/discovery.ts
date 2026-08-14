// No `server-only` marker: exercised directly by discovery.test.ts against a
// fixture, same reasoning as client.ts/connect.ts's own header comments.
// openDaptaClient (the only network-touching call this module makes) is
// itself only ever reached from API routes in practice.
import { createHash } from 'node:crypto'
import type { Tool as McpSdkTool } from '@modelcontextprotocol/sdk/types.js'
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import type { ToolPolicy } from '@/lib/mcp-connections/types'
import { openDaptaClient, type DaptaClientHandle } from './client'
import { daptaPackForTool, type DaptaPackId } from './packs'
import { getDaptaToolPolicy } from './policy'

export interface DaptaDiscoveredTool {
  name: string
  title: string
  description: string
  inputSchemaHash: string
  policy: ToolPolicy
  packId: DaptaPackId | null
}

/** Deterministic across key order — matches the hashing scheme the committed fixture (`__fixtures__/tool-discovery-2026-08-13.json`) was generated with, so a live capture and the fixture are directly comparable. */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const record = value as Record<string, unknown>
  const keys = Object.keys(record).sort()
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`
}

export function hashInputSchema(schema: unknown): string {
  return createHash('sha256').update(stableStringify(schema ?? null)).digest('hex')
}

function normalize(tool: McpSdkTool): DaptaDiscoveredTool {
  const name = tool.name
  return {
    name,
    title: typeof tool.title === 'string' ? tool.title : name,
    description: tool.description ?? '',
    inputSchemaHash: hashInputSchema(tool.inputSchema),
    policy: getDaptaToolPolicy(name),
    packId: daptaPackForTool(name),
  }
}

/**
 * Live discovery against the connected workspace's own Dapta server —
 * `listTools()` needs no workspace validity (epic README's own "important
 * connection-test consequence"), so this reads real tool definitions
 * regardless of key validity, but is only ever called with an already
 * -validated connection's decrypted key in practice (the tools/configuration
 * routes fetch the stored, previously-verified credential first).
 */
export async function listLiveDaptaTools(
  apiKey: string,
  transportFactory?: (apiKey: string) => Transport,
): Promise<DaptaDiscoveredTool[]> {
  let handle: DaptaClientHandle | undefined
  try {
    handle = await openDaptaClient(apiKey, transportFactory)
    const { tools } = await handle.client.listTools()
    return tools.map(normalize).sort((a, b) => a.name.localeCompare(b.name))
  } finally {
    await handle?.close().catch(() => undefined)
  }
}

/**
 * Sorted `(name, inputSchemaHash, policy)` tuples, hashed — PRP 03's drift
 * fingerprint. Descriptions may change without forcing a security review (a
 * name, schema, or *our own* policy assignment changing does), matching the
 * epic's "important drift consequence" note. Stored on the connection row as
 * `catalog_fingerprint`; PRP 05 is where a changed fingerprint actually gates
 * anything at connect/reconfigure time.
 */
export function computeDaptaCatalogFingerprint(tools: readonly DaptaDiscoveredTool[]): string {
  const sorted = [...tools].sort((a, b) => a.name.localeCompare(b.name))
  const tuple = sorted.map((tool) => `${tool.name}|${tool.inputSchemaHash}|${tool.policy}`).join('\n')
  return createHash('sha256').update(tuple).digest('hex')
}
