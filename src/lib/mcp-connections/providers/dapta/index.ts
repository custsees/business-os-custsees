import 'server-only'
import { registerMcpProvider } from '../../provider'
import type { McpConnectionProvider, McpDiscoveredTool, ProviderCatalogEntry } from '../../provider'
import { DAPTA_PROVIDER_CONNECTION_KEY, DAPTA_PROVIDER_ID } from './constants'

/**
 * Dapta provider adapter (dapta-mcp-integration PRP 02). `connectStrategy:
 * 'api_key'` — no OAuth redirect exists for this provider, so the connect/
 * rotate/disconnect mechanics live entirely in
 * src/app/api/mcp/providers/dapta/connection/** rather than the generic
 * OAuth-shaped routes Composio uses.
 */
const daptaProvider: McpConnectionProvider = {
  id: DAPTA_PROVIDER_ID,
  connectStrategy: 'api_key',
  // Double Composio's flat 30s (PRP 04): research/document generation and
  // Flow Studio create/update/execute calls can legitimately run longer.
  remoteTimeoutMs: 60_000,

  async listCatalogEntries(): Promise<ProviderCatalogEntry[]> {
    return [{
      providerConnectionKey: DAPTA_PROVIDER_CONNECTION_KEY,
      displayName: 'Dapta',
      description: 'Voice and text agents, Flow Studio automations, and WhatsApp — connected with a single workspace API key, no OAuth.',
      logoUrl: null,
      categories: ['voice-agents', 'automation'],
    }]
  },

  async listTools(): Promise<McpDiscoveredTool[]> {
    // Real per-connection tool discovery needs the connection's decrypted
    // credential, which this interface does not thread through — Composio's
    // equivalent uses a single app-wide COMPOSIO_API_KEY, not a per-
    // connection secret, so it never needed this. Dapta's real discovery
    // (dapta-mcp-integration PRP 03) reads the stored connection directly
    // rather than through this generic seam. Nothing in PRP 02 calls this.
    return []
  },

  async disconnect(): Promise<void> {
    // Decision 15: "Remove from Business OS," not revoke at Dapta — there is
    // nothing to call at Dapta's API. The DELETE route clears the local
    // encrypted credential and grants; this is intentionally a no-op.
  },
}

registerMcpProvider(daptaProvider)

export { daptaProvider }
