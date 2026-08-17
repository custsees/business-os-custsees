/**
 * Provider-neutral browser-safe types (dapta-mcp-integration PRP 01).
 *
 * Mirrors the secret-custody discipline src/lib/composio/types.ts established:
 * secret-bearing material (the mcp.url/mcp.headers envelope, provider ids the
 * app doesn't need to expose) is intentionally not representable here — only
 * server-only code in src/lib/mcp-connections/repository.ts and each provider
 * adapter ever touches it.
 */

export type McpConnectionState = 'pending' | 'connected' | 'failed' | 'expired' | 'revoked'

/**
 * Generic six-state risk vocabulary (dapta-mcp-integration decision 9).
 * Composio connections only ever populate safe_read/direct_effect — the
 * boolean isMutating heuristic they were classified with maps losslessly
 * onto those two. preview/commit/sensitive_read exist for providers whose
 * tools need finer distinctions (Dapta's preview/commit pairs). restricted
 * tools can never appear in a connection's allowed_tools — enforced by
 * activate_mcp_connection, not just the UI.
 */
export type ToolPolicy = 'safe_read' | 'sensitive_read' | 'preview' | 'commit' | 'direct_effect' | 'restricted'

/** The catalog/card-level connection state a provider's grid joins onto its entries — was PublicToolkitConnection. */
export interface PublicMcpConnectionState {
  state: McpConnectionState
  isActive: boolean
  enabledActionCount: number
  lastErrorCode: string | null
}

/** The action-modal / connection-detail read model. Never the URL, never the headers, never any ciphertext, never provider_metadata. Was SafeComposioConnection. */
export interface SafeMcpConnection {
  slug: string
  provider: string
  displayName: string
  state: McpConnectionState
  isActive: boolean
  allowedTools: string[]
  toolPolicyMap: Record<string, ToolPolicy>
  agentIds: string[]
  activatedAt: string | null
  endpointConfigured: boolean
  lastErrorCode: string | null
  definitionVersion: number
  /** Provider-neutral PRP 05 operations state — the same health/rate-limit machinery runs for every provider, not only Dapta. */
  consecutiveHealthFailures: number
  lastHealthCheckAt: string | null
  lastHealthOk: boolean | null
  configurationReviewRequired: boolean
  usage: { count: number; limit: number; resetsInMs: number }
}

export interface EncryptedEnvelope {
  ciphertext: string
  iv: string
  tag: string
  keyVersion: number
}

export interface ActivateMcpConnectionParams {
  slug: string
  definitionVersion: number
  allowedTools: string[]
  toolPolicyMap: Record<string, ToolPolicy>
  sessionId: string
  mcpUrlEnvelope: EncryptedEnvelope
  mcpHeadersEnvelope: EncryptedEnvelope
  agentIds: string[]
  memberExposureAcknowledged: boolean
}

/**
 * agent-mcp-equipment PRP 02 — one agent's equipment view of one active
 * connection, whether or not the agent currently holds it (the picker
 * needs the full menu, not only what's already granted).
 *
 * `isGranted: false` ⇒ `grantedTools`/`effectiveTools`/`inertTools` are all
 * `[]` regardless of what `mcp_tool_grants` might still record for this
 * slug — an agent that doesn't hold a connection can call none of its
 * tools no matter what a stale grant entry says.
 *
 * `grantedTools: undefined` (only possible when `isGranted` is `true`)
 * means "no per-agent narrowing" — every workspace-enabled tool. This is
 * the same undefined-vs-empty-array distinction `effectiveToolsForAgent`
 * establishes; this type is just where it becomes API surface.
 */
export interface SafeAgentEquipmentConnection {
  slug: string
  provider: string
  displayName: string
  isGranted: boolean
  /** The workspace ceiling — what this connection has enabled right now. */
  workspaceTools: string[]
  grantedTools: string[] | undefined
  /** workspaceTools ∩ grantedTools (or all of workspaceTools if ungranted-narrowed), minus restricted. What actually runs. */
  effectiveTools: string[]
  /** Granted but no longer enabled workspace-wide — PRP 01's kept-not-pruned stale entries, rendered visibly inert rather than silently dropped. */
  inertTools: string[]
  toolPolicyMap: Record<string, ToolPolicy>
  /** This connection's own optimistic-lock version — echoed back on PUT so a concurrent workspace-level edit fails definition_conflict instead of losing data. */
  definitionVersion: number
}

export interface SafeAgentEquipment {
  agentId: string
  connections: SafeAgentEquipmentConnection[]
}

/** The daemon-facing projection of one active connection — GET /api/openclaw/mcp-connections' per-row shape. Decrypted server-side, in memory only; never written to disk by any caller. */
export interface RuntimeMcpConnection {
  slug: string
  provider: string
  serverName: string
  displayName: string
  mcpUrl: string
  mcpHeaders: Record<string, string>
  allowedTools: string[]
  toolPolicyMap: Record<string, ToolPolicy>
  definitionVersion: number
  /** Per-tool-call ceiling (PRP 04) — the registered provider's own `remoteTimeoutMs`, not a daemon-side flat constant. */
  timeoutMs: number
}
