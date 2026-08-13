import type { PublicToolkitTool } from '@/lib/composio/types'

/**
 * Decision 5 (epic README): a freshly connected app must be safe to leave
 * alone. Every non-mutating tool defaults on, every mutating tool
 * (including one `mutating.ts` didn't recognise — its own "unknown ⇒
 * mutating" rule) defaults off. Pure so it can run both server-side (the
 * actions route's own recompute, and the GET route's first-open pre-fill)
 * and client-side (nothing — the modal never computes this itself; it only
 * ever displays what the server already decided, per this PRP's own
 * "precomputed server-side, not in the component" instruction).
 */
export function computeDefaultAllowedTools(tools: readonly Pick<PublicToolkitTool, 'slug' | 'isMutating'>[]): string[] {
  return tools.filter((tool) => !tool.isMutating).map((tool) => tool.slug)
}
