import type { McpConnectionState } from '../../types'

/** GET .../connection's response shape — never the key, endpoint, headers, ciphertext, IV/tag, or a recoverable key hint. */
export interface DaptaSafeConnection {
  id: 'dapta'
  provider: 'dapta'
  state: McpConnectionState
  isActive: boolean
  endpointConfigured: boolean
  enabledToolCount: number
  grantedAgentCount: number
  serverVersion: string | null
  lastValidatedAt: string | null
  lastErrorCode: string | null
}

/** Non-secret discovery facts stored in mcp_connections.provider_metadata for the Dapta row — never a token, key, endpoint, or header. */
export interface DaptaProviderMetadata {
  serverVersion: string | null
  protocolVersion: string | null
  lastValidatedAt: string
}
