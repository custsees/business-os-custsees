/**
 * `/capabilities` (PRP 25): a single home for what the fleet CAN do —
 * Integrations, Skills, Agents, MCP, Automations, Credentials.
 *
 * The line that decides what lives here vs. in `/deck`: **configure vs.
 * observe**. Capabilities is where you change something; Deck is where you
 * watch what happened.
 */
export const PRIMARY_CAPABILITIES_TABS = [
  'automations',
  'agents',
  'skills',
] as const

export const SECONDARY_CAPABILITIES_TABS = [
  'integrations',
  'mcp',
  'credentials',
] as const

export const CAPABILITIES_TABS = [
  ...PRIMARY_CAPABILITIES_TABS,
  ...SECONDARY_CAPABILITIES_TABS,
] as const

export type CapabilitiesTabId = (typeof CAPABILITIES_TABS)[number]

export const DEFAULT_CAPABILITIES_TAB: CapabilitiesTabId = 'automations'
