/**
 * Decision 5 (PRPs/epics/mcp-app-connections/README.md): "make it simpler for
 * the customer so they do not need to do much" means a freshly-connected app
 * must be safe to leave alone. Read-shaped actions default ON; anything that
 * sends, deletes, creates, updates, or spends defaults OFF. An action this
 * classifier has never seen defaults to OFF too — unknown ⇒ mutating, never
 * unknown ⇒ safe.
 *
 * Composio tool slugs are `TOOLKIT_VERB_NOUN` (e.g. `GMAIL_SEND_EMAIL`,
 * `GITHUB_LIST_REPOS`). Classification looks at whole underscore-separated
 * segments, not substrings, so `GMAIL_LIST_DRAFTS` isn't flagged by a
 * coincidental "ST" inside "LIST".
 */

const MUTATING_VERBS = new Set([
  'SEND', 'DELETE', 'REMOVE', 'CREATE', 'UPDATE', 'PATCH', 'EDIT', 'MODIFY',
  'ARCHIVE', 'TRASH', 'PAY', 'CHARGE', 'POST', 'PUBLISH', 'INVITE', 'SHARE',
  'REVOKE', 'DISABLE', 'ENABLE', 'CANCEL', 'REFUND', 'TRANSFER', 'MOVE',
  'UPLOAD', 'WRITE', 'SET', 'ADD', 'APPEND', 'MERGE', 'CLOSE', 'REOPEN',
  'ASSIGN', 'UNASSIGN', 'APPROVE', 'REJECT', 'SUBMIT', 'EXECUTE', 'RUN',
])

const SAFE_VERBS = new Set([
  'LIST', 'GET', 'FETCH', 'SEARCH', 'QUERY', 'FIND', 'READ', 'RETRIEVE',
  'VIEW', 'CHECK', 'DESCRIBE', 'COUNT', 'EXPORT', 'DOWNLOAD',
])

/** Given a Composio tool slug (`GMAIL_SEND_EMAIL`) or bare name, decides its PRP 04 default toggle state. Unknown verbs default to mutating (true) — see module doc. */
export function isMutating(toolSlug: string): boolean {
  const segments = toolSlug.toUpperCase().split(/[_\s-]+/).filter(Boolean)
  for (const segment of segments) {
    if (MUTATING_VERBS.has(segment)) return true
  }
  for (const segment of segments) {
    if (SAFE_VERBS.has(segment)) return false
  }
  return true
}

export function classifyTools(toolSlugs: readonly string[]): Record<string, boolean> {
  const result: Record<string, boolean> = {}
  for (const slug of toolSlugs) result[slug] = isMutating(slug)
  return result
}
