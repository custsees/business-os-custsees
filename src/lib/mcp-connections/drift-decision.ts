// No `server-only` marker: pure decision logic, directly unit-testable —
// same reasoning as policy.ts/packs.ts's own header comments. drift.ts (the
// I/O wrapper that actually reads/writes Supabase and Dapta's live server)
// imports from here and keeps the marker; this file must never import
// anything that transitively carries one (repository.ts, runtime-
// projection.ts, providers/dapta/repository.ts all do).
import { computeDaptaCatalogFingerprint, type DaptaDiscoveredTool } from './providers/dapta/discovery'
import type { ToolPolicy } from './types'

/**
 * Tool-definition drift decision (dapta-mcp-integration PRP 05) — Dapta
 * only. Fail-closed by construction: nothing here ever WIDENS a
 * connection's `allowed_tools`, only narrows it or flags it for review.
 * Composio is deliberately out of scope (PRP 05's own instruction: this
 * must not force Dapta's exact drift rules onto a provider that
 * version-controls sessions differently).
 *
 * Point 4 of the PRP's drift rules ("newly discovered tool -> classify as
 * restricted, do not select") needs no code here at all: `policy.ts`'s
 * manifest already defaults any tool name it doesn't recognize to
 * `restricted` (PRP 03), and a tool that was never selected was never in
 * `allowed_tools` to begin with — this only has to handle a
 * previously-*selected* tool changing shape or disappearing.
 */

export interface StoredDaptaTool {
  name: string
  inputSchemaHash: string
  policy: ToolPolicy
}

export interface DaptaDriftDecision {
  fingerprint: string
  liveTools: DaptaDiscoveredTool[]
  /** The new `allowed_tools` to persist — a subset of the input, never a superset. */
  nextAllowedTools: string[]
  /** Selected tools no longer on the live server, or reclassified restricted. */
  removedTools: string[]
  /** Selected tools whose input schema changed — excluded from `nextAllowedTools` until an owner/admin reviews and re-saves. */
  schemaChangedSelectedTools: string[]
  reviewRequired: boolean
  changed: boolean
}

export function computeDaptaDrift(params: {
  allowedTools: readonly string[]
  storedTools: readonly StoredDaptaTool[]
  liveTools: readonly DaptaDiscoveredTool[]
}): DaptaDriftDecision {
  const liveByName = new Map(params.liveTools.map((t) => [t.name, t]))
  const storedByName = new Map(params.storedTools.map((t) => [t.name, t]))

  const removedTools: string[] = []
  const schemaChangedSelectedTools: string[] = []
  const survivors: string[] = []

  for (const toolName of params.allowedTools) {
    const live = liveByName.get(toolName)
    if (!live || live.policy === 'restricted') {
      removedTools.push(toolName)
      continue
    }
    const stored = storedByName.get(toolName)
    if (stored && stored.inputSchemaHash !== live.inputSchemaHash) {
      schemaChangedSelectedTools.push(toolName)
      continue
    }
    survivors.push(toolName)
  }

  // Closure: a commit tool with no surviving preview counterpart is
  // meaningless (Dapta's own protocol requires the preview call first) —
  // drop it too, rather than leaving an orphaned commit grant.
  const survivorSet = new Set(survivors)
  const nextAllowedTools = survivors.filter((toolName) => {
    if (!toolName.startsWith('commit_')) return true
    return survivorSet.has(`preview_${toolName.slice('commit_'.length)}`)
  })

  return {
    fingerprint: computeDaptaCatalogFingerprint(params.liveTools),
    liveTools: [...params.liveTools],
    nextAllowedTools,
    removedTools,
    schemaChangedSelectedTools,
    reviewRequired: schemaChangedSelectedTools.length > 0,
    changed: removedTools.length > 0 || schemaChangedSelectedTools.length > 0 || nextAllowedTools.length !== survivors.length,
  }
}
