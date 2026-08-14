import 'server-only'

/**
 * Provider adapter interface + registry (dapta-mcp-integration PRP 01).
 *
 * Owns only provider-specific mechanics — catalog discovery, live tool
 * listing, endpoint preparation, and disconnect. Everything else (lifecycle
 * state, encryption, activation, grants, daemon projection) lives in
 * repository.ts and runtime-projection.ts and is identical for every
 * provider. A provider never touches Supabase directly.
 */

export type McpConnectStrategy = 'oauth_redirect' | 'api_key'

export interface ProviderCatalogEntry {
  providerConnectionKey: string
  displayName: string
  description: string
  logoUrl: string | null
  categories: string[]
}

export interface McpDiscoveredTool {
  slug: string
  name: string
  description: string
}

export interface PreparedMcpEndpoint {
  mcpUrl: string
  mcpHeaders: Record<string, string>
}

export interface McpConnectionProvider {
  readonly id: string
  readonly connectStrategy: McpConnectStrategy
  /**
   * Per-tool-call ceiling projected to the daemon (dapta-mcp-integration
   * PRP 04) — a provider-configured bound, not a global flat constant, since
   * a research/document or Flow operation can legitimately take longer than
   * a simple Composio action. The daemon independently caps every provider's
   * value below its own turn timeout regardless of what this declares.
   */
  readonly remoteTimeoutMs: number
  listCatalogEntries(): Promise<ProviderCatalogEntry[]>
  listTools(providerConnectionKey: string): Promise<McpDiscoveredTool[]>
  disconnect(providerConnectionKey: string, providerMetadata: Record<string, unknown>): Promise<void>
}

const registry = new Map<string, McpConnectionProvider>()

/** Registered once, at module load, by each provider adapter file — see providers/composio.ts's own registration call. Duplicate ids are a programming error, not a runtime possibility to degrade gracefully from. */
export function registerMcpProvider(provider: McpConnectionProvider): void {
  if (registry.has(provider.id)) {
    throw new Error(`mcp_provider_already_registered: ${provider.id}`)
  }
  registry.set(provider.id, provider)
}

export function getMcpProvider(id: string): McpConnectionProvider {
  const provider = registry.get(id)
  if (!provider) throw new Error(`mcp_provider_unknown: ${id}`)
  return provider
}

export function listRegisteredMcpProviders(): McpConnectionProvider[] {
  return [...registry.values()]
}
