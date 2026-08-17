/**
 * Browser-safe types for the App Connections catalog — the catalog/grid
 * shape (PublicToolkit/PublicToolkitTool/ComposioCatalogResponse) stays
 * Composio-specific here since the curated shortlist and its categories are
 * Composio's own data (dapta-mcp-integration PRP 01 — this may change once a
 * second provider needs a catalog grid of its own). Connection *state*
 * (McpConnectionState/SafeMcpConnection) is provider-neutral and lives in
 * src/lib/mcp-connections/types.ts — re-exported here under their old names
 * for every existing Composio-specific call site.
 *
 * Secret-bearing material (the Composio session's `mcp.url`/`mcp.headers`,
 * their encrypted envelopes, and Composio's own connected-account/session
 * ids) is intentionally not representable here — mirrors
 * src/features/custom-actions/types.ts's header discipline. Server-only code
 * in this folder owns those; only PublicToolkit/PublicToolkitTool/
 * SafeComposioConnection shapes ever reach a route response.
 */

import type { McpConnectionState, PublicMcpConnectionState, SafeMcpConnection } from '@/lib/mcp-connections/types'

export type ComposioConnectionState = McpConnectionState
export type PublicToolkitConnection = PublicMcpConnectionState
export type SafeComposioConnection = SafeMcpConnection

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
