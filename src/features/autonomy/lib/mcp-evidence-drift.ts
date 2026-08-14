import type { DeckMcpConnectionInfo } from '@/features/deck/types'

/**
 * Pure lookup/classification for a job's remote-MCP-tool evidence link
 * (dapta-mcp-integration PRP 06) — a 'tool' linkedKind is overloaded
 * between a Connected Action id and an MCP qualified tool name
 * (mcp__<server>__<tool>); this module only ever handles the latter.
 * CoverageView.tsx calls these against its own already-fetched
 * DeckInventory.mcpConnections; kept pure and separate so the drift/
 * not-observed classification is independently testable.
 */

export function findMcpToolEvidence(
  connections: readonly DeckMcpConnectionInfo[] | undefined,
  qualifiedName: string,
): { connection: DeckMcpConnectionInfo; tool: DeckMcpConnectionInfo['allowedTools'][number] } | null {
  for (const connection of connections ?? []) {
    const tool = connection.allowedTools.find((t) => t.qualifiedName === qualifiedName)
    if (tool) return { connection, tool }
  }
  return null
}

/** Not found means either the connection is no longer active or this specific tool is no longer granted (drift/reconfigure removed it) — either way, evidence drift, not a silent unlink or demotion. */
export function isMcpToolLinkDrifted(connections: readonly DeckMcpConnectionInfo[] | undefined, qualifiedName: string): boolean {
  return findMcpToolEvidence(connections, qualifiedName) === null
}

/** "A Dapta tool with zero invocations may still be valid configured evidence, but the UI labels it 'not observed yet' rather than claiming runtime proof" — deliberately distinct from drift: the tool is still genuinely there, just never called. */
export function isMcpToolEvidenceNotObserved(connections: readonly DeckMcpConnectionInfo[] | undefined, qualifiedName: string): boolean {
  const found = findMcpToolEvidence(connections, qualifiedName)
  return found !== null && found.tool.invocations === 0
}
