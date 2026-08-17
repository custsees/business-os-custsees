import { getDaptaEquipmentForBlueprint } from '@/features/autonomy/data/equipment/dapta'
import { getDaptaPack } from '@/lib/mcp-connections/providers/dapta/packs'

/**
 * agent-mcp-equipment PRP 03 — pure selection state for `AgentEquipmentPicker`.
 * No `server-only` import, transitively either, so this stays directly
 * unit-testable the way `dapta-mcp-integration` established repeatedly.
 *
 * Key: connection slug. `null` ⇒ full grant (every workspace-enabled tool —
 * the API's `tools: null`). `string[]` ⇒ narrowed grant, possibly empty. A
 * slug absent from the map means "not equipped" — this picker's UI only
 * ever writes a key here when its checkbox is checked, never `undefined`
 * inside the record itself.
 */
export type AgentEquipmentSelectionMap = Record<string, string[] | null>

interface OriginalEquipmentConnection {
  slug: string
  isGranted: boolean
  definitionVersion: number
}

export interface ComputedEquipmentSave {
  connections: Array<{ slug: string; tools: string[] | null; definitionVersion: number }>
  revoke: Array<{ slug: string; definitionVersion: number }>
}

/** Seeds a selection map from a loaded `SafeAgentEquipment` — only connections the agent already holds become keys. */
export function initialSelectionFromEquipment(
  connections: readonly { slug: string; isGranted: boolean; grantedTools: string[] | undefined }[],
): AgentEquipmentSelectionMap {
  const selection: AgentEquipmentSelectionMap = {}
  for (const conn of connections) {
    if (conn.isGranted) selection[conn.slug] = conn.grantedTools ?? null
  }
  return selection
}

/** Checking a connection on defaults it to a full grant; unchecking removes the key entirely (never leaves an explicit-empty-array as "unchecked"). */
export function toggleConnectionGranted(selection: AgentEquipmentSelectionMap, slug: string, granted: boolean): AgentEquipmentSelectionMap {
  const next = { ...selection }
  if (granted) {
    next[slug] = null
  } else {
    delete next[slug]
  }
  return next
}

/** Switches a connection back to "every workspace tool" — collapses any narrowing. */
export function setConnectionFullGrant(selection: AgentEquipmentSelectionMap, slug: string): AgentEquipmentSelectionMap {
  return { ...selection, [slug]: null }
}

/**
 * Toggles one tool. If the connection is currently a full grant (`null`),
 * the first toggle materializes it into an explicit list seeded from every
 * workspace tool *except* the one just unchecked — flipping one checkbox in
 * an "all selected" view should read as "all except this one," not silently
 * jump to "only this one."
 */
export function toggleTool(
  selection: AgentEquipmentSelectionMap,
  slug: string,
  workspaceTools: readonly string[],
  tool: string,
): AgentEquipmentSelectionMap {
  const current = selection[slug]
  const baseline = current === null || current === undefined ? [...workspaceTools] : current
  const next = baseline.includes(tool) ? baseline.filter((t) => t !== tool) : [...baseline, tool]
  return { ...selection, [slug]: next }
}

/**
 * Decision 5 — hire pre-fill from the blueprint's Dapta pack mapping.
 * Ticks required-pack tools but never overwrites a selection already
 * present (an explicit prior choice, including "unchecked," always wins
 * over a suggestion), and never ticks a tool the connection hasn't actually
 * enabled workspace-wide (`workspaceTools` is the real ceiling — a
 * recommendation for a tool nobody turned on would tick an invisible
 * selection the picker has no checkbox for, since its tool list is built
 * from `workspaceTools` too, and it would only surface as a `tool_not_enabled`
 * rejection at save time). No-op for a blueprint with no Dapta mapping, a
 * connection slug that isn't `'dapta'`, or a workspace where Dapta isn't
 * connected/configured at all — the mapping is Dapta-only today (decision
 * 4's consequence, documented on PRP 03).
 */
function daptaRequiredPackTools(blueprintId: string | null): Set<string> {
  if (!blueprintId) return new Set()
  const requirement = getDaptaEquipmentForBlueprint(blueprintId)
  if (!requirement) return new Set()
  const tools = new Set<string>()
  for (const packId of requirement.requiredPackIds) {
    for (const tool of getDaptaPack(packId)?.tools ?? []) tools.add(tool)
  }
  return tools
}

export function applyBlueprintRecommendation(
  selection: AgentEquipmentSelectionMap,
  blueprintId: string | null,
  daptaWorkspaceTools: readonly string[] | undefined,
): AgentEquipmentSelectionMap {
  if (!blueprintId || 'dapta' in selection || !daptaWorkspaceTools) return selection
  const enabled = new Set(daptaWorkspaceTools)
  const tools = [...daptaRequiredPackTools(blueprintId)].filter((tool) => enabled.has(tool))
  if (tools.length === 0) return selection
  return { ...selection, dapta: tools }
}

/** True when `slug`'s current selection came entirely from `applyBlueprintRecommendation` and the picker should still badge it as a suggestion rather than a confirmed choice — purely a display hint, computed fresh each render rather than tracked as separate state. */
export function isBlueprintRecommended(
  selection: AgentEquipmentSelectionMap,
  blueprintId: string | null,
  slug: string,
  daptaWorkspaceTools: readonly string[] | undefined,
): boolean {
  if (slug !== 'dapta' || !blueprintId || !daptaWorkspaceTools) return false
  const current = selection[slug]
  if (!Array.isArray(current)) return false
  const enabled = new Set(daptaWorkspaceTools)
  const tools = [...daptaRequiredPackTools(blueprintId)].filter((tool) => enabled.has(tool))
  return tools.length > 0 && current.length === tools.length && current.every((tool) => tools.includes(tool))
}

/**
 * The save payload: `connections` for anything currently checked,
 * `revoke` for anything the agent held before that is no longer checked.
 * A connection never held and still unchecked appears in neither list —
 * omitting a no-op call, not just an empty tool set.
 */
export function computeEquipmentSave(
  selection: AgentEquipmentSelectionMap,
  originalConnections: readonly OriginalEquipmentConnection[],
): ComputedEquipmentSave {
  const connections: ComputedEquipmentSave['connections'] = []
  const revoke: ComputedEquipmentSave['revoke'] = []

  for (const conn of originalConnections) {
    const isSelected = Object.prototype.hasOwnProperty.call(selection, conn.slug)
    if (isSelected) {
      connections.push({ slug: conn.slug, tools: selection[conn.slug], definitionVersion: conn.definitionVersion })
    } else if (conn.isGranted) {
      revoke.push({ slug: conn.slug, definitionVersion: conn.definitionVersion })
    }
  }

  return { connections, revoke }
}
