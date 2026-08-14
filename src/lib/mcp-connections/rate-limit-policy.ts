// No `server-only` marker: pure policy constants/lookup, directly
// unit-testable — same reasoning as drift-decision.ts/health-decision.ts's
// own header comments. runs.ts (the I/O wrapper that actually counts/claims
// rows in Supabase) imports from here and keeps the marker.

/** Generous connection-wide ceiling (dapta-mcp-integration PRP 05) — a hard backstop against a runaway loop, not a normal-use throttle. */
export const DEFAULT_CONNECTION_LIMIT = 200

/** Applies only to direct_effect calls (no provider-side preview to undo a mistake). */
export const DEFAULT_DIRECT_EFFECT_SUB_LIMIT = 20

/** `create_voice_agent` is billable and non-idempotent — a real second mistake costs real money and creates a real duplicate agent, so it gets a materially tighter ceiling than the generic direct_effect default. */
const DIRECT_EFFECT_SUB_LIMIT_OVERRIDES: Record<string, number> = {
  'dapta:create_voice_agent': 3,
}

export function directEffectSubLimit(provider: string, toolName: string): number {
  return DIRECT_EFFECT_SUB_LIMIT_OVERRIDES[`${provider}:${toolName}`] ?? DEFAULT_DIRECT_EFFECT_SUB_LIMIT
}
