/**
 * `/capabilities` (PRP 25): a single home for what the fleet CAN do —
 * Integrations, Skills, Agents, MCP, Automations, Credentials.
 *
 * The line that decides what lives here vs. in `/deck`: **configure vs.
 * observe**. Capabilities is where you change something; Deck is where you
 * watch what happened.
 */
export const CAPABILITIES_TABS = [
  'integrations',
  'skills',
  'agents',
  'mcp',
  'automations',
  'credentials',
] as const

export type CapabilitiesTabId = (typeof CAPABILITIES_TABS)[number]

export const DEFAULT_CAPABILITIES_TAB: CapabilitiesTabId = 'integrations'
