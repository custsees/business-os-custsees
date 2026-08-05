import type { Department } from '../data'

/**
 * Department → colour (globals.css, PRP 05 / autonomy-family-mode PRP 02).
 * Department colour marks WHICH department, never WHAT state (§6.3) — this
 * helper is the only place a department becomes a colour, so that rule is
 * easy to audit: grep for callers instead of hex codes scattered across
 * components.
 *
 * CSS's own `var(--x, fallback)` syntax does the "prefer a themed
 * --dept-<id> token, else the catalog's own literal colour" resolution — no
 * JS-side detection needed, and it degrades correctly for a catalog nobody
 * has added a --dept-* token for yet (family, or any future one). Simpler
 * than a per-mode token table: previously this looked up a fixed
 * business-only id map and fell back to `var(--muted)` for anything else —
 * every non-business department silently read as "disabled" grey, the
 * exact bug this rewrite exists to remove.
 */
export function departmentColorVar(dept: Department | undefined): string {
  if (!dept) return 'var(--muted)'
  return `var(--dept-${dept.id}, ${dept.color})`
}
