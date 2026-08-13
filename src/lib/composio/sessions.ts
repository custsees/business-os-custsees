import 'server-only'
import { SessionPreset } from '@composio/core'
import { getComposioClient } from './client'

/**
 * Composio Sessions — the mint step behind the PRP 04 action-selection modal.
 *
 * Ground-truth correction found while implementing (the epic's own PRP text
 * quoted `sessionPreset: 'DIRECT_TOOLS'`, an upper-case string): the real
 * value is the exported `SessionPreset.DIRECT_TOOLS` constant, which is the
 * lower-case wire value `'direct_tools'` (`src/types/toolRouter.types.ts` in
 * the installed `@composio/core` package). Passing the upper-case string
 * literal would fail the SDK's own Zod validation before any request left
 * the process.
 *
 * `manageConnections: false` is passed explicitly even though the
 * `DIRECT_TOOLS` preset already defaults it to `false` server-side
 * (`applyDirectToolsPresetDefaults` in the same file) — explicit here is
 * cheap insurance against that preset default ever changing.
 *
 * `session.mcp.headers` is typed `Record<string,string> | undefined`
 * (`ToolRouterMCPServerConfigSchema`) — this confirms the PRP's own stated
 * assumption. Treated as `{}` when absent rather than a special case: an
 * empty headers envelope is still valid material to store and spread.
 */

export interface MintedSession {
  sessionId: string
  mcpUrl: string
  mcpHeaders: Record<string, string>
}

function extractMcp(session: { sessionId: string; mcp: { url: string; headers?: Record<string, string> } }): MintedSession {
  return { sessionId: session.sessionId, mcpUrl: session.mcp.url, mcpHeaders: session.mcp.headers ?? {} }
}

/** First activation of a connection — mints a new session. */
export async function createConnectionSession(params: {
  userId: string
  toolkitSlug: string
  authConfigId: string
  connectedAccountId: string
  allowedTools: string[]
}): Promise<MintedSession> {
  const composio = getComposioClient()
  const session = await composio.sessions.create(params.userId, {
    toolkits: [params.toolkitSlug],
    tools: { [params.toolkitSlug]: { enable: params.allowedTools } },
    authConfigs: { [params.toolkitSlug]: params.authConfigId },
    connectedAccounts: { [params.toolkitSlug]: params.connectedAccountId },
    manageConnections: false,
    mcp: true,
    sessionPreset: SessionPreset.DIRECT_TOOLS,
  })
  return extractMcp(session)
}

/**
 * Re-saving an already-activated connection's action list — updates the
 * existing session in place rather than minting a new one (ground truth:
 * `session.mcp.url`/`.headers` stay valid across an update; `update()`
 * mutates `configVersion`/`preload`/`warnings` only, never `mcp`). The
 * session object returned by `use({ mcp: true })` is the one `.mcp` is read
 * off after `update()` resolves — `update()`'s own return value is `void`.
 */
export async function updateConnectionSession(params: {
  sessionId: string
  toolkitSlug: string
  allowedTools: string[]
}): Promise<MintedSession> {
  const composio = getComposioClient()
  const session = await composio.sessions.use(params.sessionId, { mcp: true })
  await session.update({ tools: { [params.toolkitSlug]: { enable: params.allowedTools } } })
  return extractMcp(session)
}
