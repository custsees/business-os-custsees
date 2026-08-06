// agent-blueprint-hiring-flow PRP 01 — pure logic for scaffolding a draft
// agent from a catalog blueprint. Split out from the route handler so it's
// testable without a Supabase/daemon round-trip.

/**
 * Blueprint ids already satisfy the fleet's `^[a-z0-9-]+$` id charset (both
 * catalogs are authored that way — see docs/AGENT-TAXONOMY.md's decision
 * log). Slugging the id itself (not the display name) is collision-free by
 * construction; this still defensively lowercases/strips anything that
 * isn't in the charset in case that invariant is ever violated.
 */
export function slugifyBlueprintId(blueprintId: string): string {
  return blueprintId
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

/**
 * First id in `baseId`, `baseId-2`, `baseId-3`, … not already present in
 * `existingIds`. Mirrors NewAgentForm's manual "type until it's free" UX,
 * just automated for a hire's generated id.
 */
export function dedupeAgentId(baseId: string, existingIds: ReadonlySet<string>): string {
  if (!existingIds.has(baseId)) return baseId
  let n = 2
  while (existingIds.has(`${baseId}-${n}`)) n++
  return `${baseId}-${n}`
}

/**
 * True only for a row that could only ever be a never-activated hire draft —
 * the predicate PRP 02 needs before a hard DELETE is safe. Deliberately
 * conjunctive and narrow (see 02-review-screen.md's "Discard" section): the
 * existing DELETE route already soft-deletes everything else, and a draft
 * that was never activated cannot have accumulated real references for a
 * hard delete to orphan.
 *
 * Not airtight on its own — see the DELETE route's own comment for the
 * known false positive (a real agent manually soft-deleted while it still
 * carried blueprint_ids looks identical) and the extra chat_sessions check
 * layered on top there.
 */
export function isDiscardableDraft(row: {
  isActive: boolean
  isDefault: boolean
  blueprintIds: string[] | null
}): boolean {
  return !row.isActive && !row.isDefault && !!row.blueprintIds && row.blueprintIds.length > 0
}
