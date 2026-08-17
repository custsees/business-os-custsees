/**
 * Decisions 11 + 13 (PRPs/epics/mcp-app-connections/README.md): the app
 * catalog shows a curated shortlist, not Composio's full ~1200-toolkit
 * catalog — "so they do not need to do much" is the brief, and a wall of
 * apps is a worse experience than a good handful. `mode` follows the same
 * "absent means every mode" carry-over rule as `agent_fleet_config.mode`
 * and each cron's `mode` field: a toolkit with no `mode` shows in both a
 * `business` and a `family` installation.
 *
 * Widened from 20 to ~100 slugs on 2026-08-14 per direct owner instruction:
 * confirmed live against Composio (`GET /api/v3.1/toolkits`, `total_items`
 * was 1201 that day) that a curated shortlist of only 20 was leaving well
 * over a thousand real, connectable integrations invisible, when the ask
 * was "at least 80" visible with pagination/filtering to browse them (see
 * `AppCatalogGrid.tsx`'s pager). Every slug below was verified against a
 * live catalog listing before being added — a typo here doesn't error, it
 * just silently vanishes from the grid (`catalog.ts`'s `fetchCatalog()`
 * drops any curated slug that isn't found).
 *
 * Product copy, not customer data — adding an app here is a one-line PR.
 * Order is display order, not alphabetical.
 */

export interface CuratedToolkit {
  slug: string
  mode?: 'business' | 'family'
}

export const CURATED_TOOLKITS: readonly CuratedToolkit[] = [
  // Email, calendar, docs, storage — general productivity, both modes.
  { slug: 'gmail' },
  { slug: 'googlecalendar' },
  { slug: 'googledrive' },
  { slug: 'googlesheets' },
  { slug: 'googledocs' },
  { slug: 'googletasks' },
  { slug: 'googlemeet' },
  { slug: 'outlook' },
  { slug: 'one_drive' },
  { slug: 'share_point' },
  { slug: 'notion' },
  { slug: 'dropbox' },
  { slug: 'box' },
  { slug: 'airtable' },
  { slug: 'coda' },
  { slug: 'figma' },
  { slug: 'canva' },
  { slug: 'miro' },
  { slug: 'typeform' },
  { slug: 'survey_monkey' },
  { slug: 'formsite' },
  { slug: 'calendly' },
  { slug: 'cal' },
  { slug: 'docusign' },
  { slug: 'dropbox_sign' },

  // Chat, meetings, social — both modes.
  { slug: 'slack', mode: 'business' },
  { slug: 'discord' },
  { slug: 'microsoft_teams', mode: 'business' },
  { slug: 'zoom', mode: 'business' },
  { slug: 'webex', mode: 'business' },
  { slug: 'dialpad', mode: 'business' },
  { slug: 'twitter' },
  { slug: 'linkedin', mode: 'business' },
  { slug: 'facebook' },
  { slug: 'reddit' },
  { slug: 'youtube' },
  { slug: 'whatsapp' },

  // Project/task management — mostly both modes, a few business-flavored.
  { slug: 'linear', mode: 'business' },
  { slug: 'trello' },
  { slug: 'asana', mode: 'business' },
  { slug: 'todoist' },
  { slug: 'jira', mode: 'business' },
  { slug: 'confluence', mode: 'business' },
  { slug: 'clickup' },
  { slug: 'monday', mode: 'business' },
  { slug: 'wrike', mode: 'business' },
  { slug: 'productboard', mode: 'business' },
  { slug: 'shortcut', mode: 'business' },
  { slug: 'process_street', mode: 'business' },

  // CRM / sales — business.
  { slug: 'hubspot', mode: 'business' },
  { slug: 'salesforce', mode: 'business' },
  { slug: 'pipedrive', mode: 'business' },
  { slug: 'zoho', mode: 'business' },
  { slug: 'zoho_bigin', mode: 'business' },
  { slug: 'attio', mode: 'business' },
  { slug: 'close', mode: 'business' },
  { slug: 'kommo', mode: 'business' },
  { slug: 'apollo', mode: 'business' },
  { slug: 'affinity', mode: 'business' },

  // Support / helpdesk — business.
  { slug: 'zendesk', mode: 'business' },
  { slug: 'freshdesk', mode: 'business' },
  { slug: 'zoho_desk', mode: 'business' },
  { slug: 'gorgias', mode: 'business' },

  // Dev tools — business.
  { slug: 'github', mode: 'business' },
  { slug: 'bitbucket', mode: 'business' },
  { slug: 'sentry', mode: 'business' },
  { slug: 'launch_darkly', mode: 'business' },
  { slug: 'ngrok', mode: 'business' },
  { slug: 'contentful', mode: 'business' },

  // Commerce / payments — business.
  { slug: 'stripe', mode: 'business' },
  { slug: 'shopify', mode: 'business' },
  { slug: 'square', mode: 'business' },
  { slug: 'webflow', mode: 'business' },
  { slug: 'flutterwave', mode: 'business' },

  // Marketing / email — business.
  { slug: 'mailchimp', mode: 'business' },
  { slug: 'klaviyo', mode: 'business' },
  { slug: 'sendgrid', mode: 'business' },
  { slug: 'brevo', mode: 'business' },
  { slug: 'mailerlite', mode: 'business' },
  { slug: 'semrush', mode: 'business' },
  { slug: 'ahrefs', mode: 'business' },
  { slug: 'moz', mode: 'business' },
  { slug: 'googleads', mode: 'business' },
  { slug: 'metaads', mode: 'business' },

  // Analytics — business.
  { slug: 'google_analytics', mode: 'business' },
  { slug: 'mixpanel', mode: 'business' },
  { slug: 'amplitude', mode: 'business' },
  { slug: 'posthog', mode: 'business' },

  // Accounting / finance — business, plus one family-mode personal budget.
  { slug: 'freshbooks', mode: 'business' },
  { slug: 'netsuite', mode: 'business' },
  { slug: 'zoho_books', mode: 'business' },
  { slug: 'lexoffice', mode: 'business' },
  { slug: 'pandadoc', mode: 'business' },
  { slug: 'ynab', mode: 'family' },

  // HR / recruiting — business.
  { slug: 'bamboohr', mode: 'business' },
  { slug: 'lever', mode: 'business' },
  { slug: 'ashby', mode: 'business' },
  { slug: 'breezy_hr', mode: 'business' },
] as const

const CURATED_BY_SLUG = new Map(CURATED_TOOLKITS.map((t) => [t.slug, t] as const))

export function isCuratedToolkit(slug: string): boolean {
  return CURATED_BY_SLUG.has(slug)
}

/** `installationMode` is the resolved `getModuleState('autonomy').mode` value (`'business' | 'family'`), or null if the autonomy module is off/unset — treated as "show everything," matching the carry-over default elsewhere in this app. */
export function curatedSlugsForMode(installationMode: 'business' | 'family' | null): readonly string[] {
  return CURATED_TOOLKITS.filter((t) => !t.mode || !installationMode || t.mode === installationMode).map((t) => t.slug)
}
