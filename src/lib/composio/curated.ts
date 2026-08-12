/**
 * Decisions 11 + 13 (PRPs/epics/mcp-app-connections/README.md): the app
 * catalog shows a curated shortlist, not Composio's full ~1000-toolkit
 * catalog — "so they do not need to do much" is the brief, and a wall of
 * apps is a worse experience than a good twenty. `mode` follows the same
 * "absent means every mode" carry-over rule as `agent_fleet_config.mode`
 * and each cron's `mode` field: a toolkit with no `mode` shows in both a
 * `business` and a `family` installation.
 *
 * Product copy, not customer data — adding an app here is a one-line PR.
 * Order is display order, not alphabetical.
 */

export interface CuratedToolkit {
  slug: string
  mode?: 'business' | 'family'
}

export const CURATED_TOOLKITS: readonly CuratedToolkit[] = [
  { slug: 'gmail' },
  { slug: 'googlecalendar' },
  { slug: 'googledrive' },
  { slug: 'notion' },
  { slug: 'slack', mode: 'business' },
  { slug: 'github', mode: 'business' },
  { slug: 'hubspot', mode: 'business' },
  { slug: 'stripe', mode: 'business' },
  { slug: 'linear', mode: 'business' },
  { slug: 'zoom', mode: 'business' },
  { slug: 'googlesheets' },
  { slug: 'googledocs' },
  { slug: 'trello' },
  { slug: 'asana', mode: 'business' },
  { slug: 'shopify', mode: 'business' },
  { slug: 'todoist' },
  { slug: 'dropbox' },
  { slug: 'airtable' },
  { slug: 'typeform' },
  { slug: 'canva' },
] as const

const CURATED_BY_SLUG = new Map(CURATED_TOOLKITS.map((t) => [t.slug, t] as const))

export function isCuratedToolkit(slug: string): boolean {
  return CURATED_BY_SLUG.has(slug)
}

/** `installationMode` is the resolved `getModuleState('autonomy').mode` value (`'business' | 'family'`), or null if the autonomy module is off/unset — treated as "show everything," matching the carry-over default elsewhere in this app. */
export function curatedSlugsForMode(installationMode: 'business' | 'family' | null): readonly string[] {
  return CURATED_TOOLKITS.filter((t) => !t.mode || !installationMode || t.mode === installationMode).map((t) => t.slug)
}
