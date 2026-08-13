/**
 * Browser-safe types for the App Connections catalog and connection state.
 *
 * Secret-bearing material (the Composio session's `mcp.url`/`mcp.headers`,
 * their encrypted envelopes, and Composio's own connected-account/session
 * ids) is intentionally not representable here — mirrors
 * src/features/custom-actions/types.ts's header discipline. Server-only code
 * in this folder owns those; only PublicToolkit/PublicToolkitTool/
 * SafeComposioConnection shapes ever reach a route response.
 */

export type ComposioConnectionState = 'pending' | 'connected' | 'failed' | 'expired' | 'revoked'

export interface PublicToolkitConnection {
  state: ComposioConnectionState
  isActive: boolean
  enabledActionCount: number
  lastErrorCode: string | null
}

export interface PublicToolkit {
  slug: string
  name: string
  description: string
  categories: string[]
  logoUrl: string | null
  connection: PublicToolkitConnection | null
}

export interface PublicToolkitTool {
  slug: string
  name: string
  description: string
  isMutating: boolean
}

export interface ComposioCatalogResponse {
  configured: boolean
  categories: string[]
  toolkits: PublicToolkit[]
}

/** The action-modal / connection-detail read model. Never the URL, never the headers, never any ciphertext. */
export interface SafeComposioConnection {
  slug: string
  displayName: string
  state: ComposioConnectionState
  isActive: boolean
  allowedTools: string[]
  agentIds: string[]
  activatedAt: string | null
  endpointConfigured: boolean
  lastErrorCode: string | null
  definitionVersion: number
}
