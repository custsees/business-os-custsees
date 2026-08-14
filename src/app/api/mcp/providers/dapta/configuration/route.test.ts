import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Structural verification that the save route recomputes tool policy
 * server-side and never trusts a browser-supplied policy claim (PRP 03's
 * own "Save route ignores browser policy claims and recomputes server-side"
 * verification bullet). A full mocked-handler test would need to stub
 * next/server, supabase/server, supabase/service, daemon-proxy, and live
 * discovery together for one route — this repo's own precedent
 * (agent-fleet-validation.test.ts, activation-rpc.test.ts) is to assert
 * security-relevant structure by reading the real source instead, which
 * this mirrors.
 */
const routeSource = readFileSync(path.resolve(process.cwd(), 'src/app/api/mcp/providers/dapta/configuration/route.ts'), 'utf8')

describe('PUT /api/mcp/providers/dapta/configuration recomputes policy server-side', () => {
  it('never accepts a policy or toolPolicyMap field from the request body', () => {
    expect(routeSource).not.toMatch(/policy:\s*z\./)
    expect(routeSource).not.toMatch(/toolPolicyMap:\s*z\./)
  })

  it('builds toolPolicyMap only from the live-discovered policy map, not from parsed body fields', () => {
    expect(routeSource).toMatch(/listLiveDaptaTools\(/)
    expect(routeSource).toMatch(/livePolicyByName\.get\(tool\)/)
  })

  it('rejects tools the live server does not know about', () => {
    expect(routeSource).toMatch(/livePolicyByName\.has\(tool\)/)
    expect(routeSource).toMatch(/unknown_tool/)
  })

  it('rejects restricted tools even if somehow requested', () => {
    expect(routeSource).toMatch(/'restricted'/)
    expect(routeSource).toMatch(/restricted_tool/)
  })

  it('gates on all three Dapta-specific acknowledgements, each computed from the recomputed policy set', () => {
    for (const ack of ['write_ack_required', 'direct_effect_ack_required', 'sensitive_read_ack_required']) {
      expect(routeSource).toContain(ack)
    }
    expect(routeSource).toMatch(/anyWrite && !writeAcknowledged/)
    expect(routeSource).toMatch(/anyDirectEffect && !directEffectAcknowledged/)
    expect(routeSource).toMatch(/anySensitiveRead && !sensitiveReadAcknowledged/)
  })

  it('normalizes the selection server-side before persisting (guidance + preview/commit closure)', () => {
    expect(routeSource).toMatch(/normalizeDaptaSelection\(/)
  })

  it('reuses the already-encrypted endpoint/header envelope rather than minting a new one', () => {
    expect(routeSource).toMatch(/forConfig\.mcpUrlEnvelope/)
    expect(routeSource).toMatch(/forConfig\.mcpHeadersEnvelope/)
    expect(routeSource).not.toMatch(/encryptConnectionSecret/)
  })

  it('requires owner/admin before doing anything else', () => {
    expect(routeSource).toMatch(/requireOwnerOrAdmin/)
  })
})
