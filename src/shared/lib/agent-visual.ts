/**
 * Fallback visual identity for an agent with no `avatar`/`color` set in
 * agent_fleet_config (PRP 22, decision 4). Config-editable avatars are the
 * primary path — this only fires for legacy rows and the synthesized
 * single-default agent, so every agent chip renders something intentional
 * instead of a blank circle. Deterministic: the same id always derives the
 * same color, so an agent's identity doesn't flicker between renders/reloads.
 * Shared between the chat agent panel and the Settings agents editor.
 */

// Chosen to read well as both a solid chip background (Settings) and a
// low-alpha tint (chat panel) — same hue family as the rest of the palette
// used for chips elsewhere in the app (deck-chip-*, nav-item-active).
const FALLBACK_PALETTE = [
  '#f97316', // orange
  '#3b82f6', // blue
  '#a855f7', // purple
  '#10b981', // emerald
  '#ec4899', // pink
  '#eab308', // amber
  '#06b6d4', // cyan
  '#ef4444', // red
]

function hashString(id: string): number {
  let hash = 0
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  }
  return hash
}

export function fallbackAgentColor(id: string): string {
  return FALLBACK_PALETTE[hashString(id) % FALLBACK_PALETTE.length]
}

export function agentInitial(name: string): string {
  const trimmed = name.trim()
  return trimmed ? trimmed[0].toUpperCase() : '?'
}

export interface AgentVisual {
  /** An emoji/glyph when `avatar` is configured; undefined ⇒ render `initial` instead. */
  glyph?: string
  initial: string
  color: string
}

export function resolveAgentVisual(agent: { id: string; name: string; avatar?: string; color?: string }): AgentVisual {
  return {
    glyph: agent.avatar,
    initial: agentInitial(agent.name),
    color: agent.color ?? fallbackAgentColor(agent.id),
  }
}
