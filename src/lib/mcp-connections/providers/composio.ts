import 'server-only'
import { listToolkits, listToolkitTools } from '@/lib/composio/catalog'
import { revokeConnectedAccount } from '@/lib/composio/connect'
import { isComposioConfigured } from '@/lib/composio/client'
import { registerMcpProvider } from '../provider'
import type { McpConnectionProvider, McpDiscoveredTool, ProviderCatalogEntry } from '../provider'

/**
 * Composio provider adapter (dapta-mcp-integration PRP 01). Delegates every
 * SDK-calling concern to the existing src/lib/composio/** helpers rather than
 * duplicating them — this file only reshapes their output into the generic
 * provider contract. OAuth-specific mechanics (connect/callback/status,
 * session minting, auth-config resolution) are NOT part of this adapter:
 * they stay behind /api/composio/**'s own routes, which the epic's own PRP
 * explicitly allows to remain provider-specific since Composio's hosted
 * redirect flow has no generic equivalent yet (Dapta's connectStrategy is
 * api_key, not oauth_redirect — a shared "begin connect" method would be a
 * false abstraction with a single real implementation).
 *
 * listCatalogEntries() intentionally ignores installationMode — the
 * mode-aware, connection-joined, curated-shortlist response the actual grid
 * renders is still served by GET /api/composio/toolkits calling
 * listToolkits()/listConnectionsBySlug() directly (decision: "the screen may
 * look the same" — no regression in the customer-facing catalog behavior).
 * This adapter's listCatalogEntries() backs the new, additive
 * GET /api/mcp/catalog only.
 */
const composioProvider: McpConnectionProvider = {
  id: 'composio',
  connectStrategy: 'oauth_redirect',
  // Unchanged from the daemon's pre-PRP-04 flat constant — Composio actions
  // are simple, fast calls; no evidence yet that they need more.
  remoteTimeoutMs: 30_000,

  async listCatalogEntries(): Promise<ProviderCatalogEntry[]> {
    if (!isComposioConfigured()) return []
    const catalog = await listToolkits(null)
    if (!catalog.configured) return []
    return catalog.toolkits.map((toolkit) => ({
      providerConnectionKey: toolkit.slug,
      displayName: toolkit.name,
      description: toolkit.description,
      logoUrl: toolkit.logoUrl,
      categories: toolkit.categories,
    }))
  },

  async listTools(providerConnectionKey: string): Promise<McpDiscoveredTool[]> {
    const tools = await listToolkitTools(providerConnectionKey)
    return tools.map((tool) => ({ slug: tool.slug, name: tool.name, description: tool.description }))
  },

  async disconnect(_providerConnectionKey: string, providerMetadata: Record<string, unknown>): Promise<void> {
    const connectedAccountId = providerMetadata.connectedAccountId
    if (typeof connectedAccountId === 'string' && connectedAccountId) {
      await revokeConnectedAccount(connectedAccountId)
    }
  },
}

registerMcpProvider(composioProvider)

export { composioProvider }
