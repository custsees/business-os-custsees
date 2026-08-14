import { describe, expect, it } from 'vitest'
import { decideHealthUpdate } from './health-decision'

describe('decideHealthUpdate', () => {
  it('resets the consecutive-failure counter on success', () => {
    const decision = decideHealthUpdate({ state: 'connected', consecutiveHealthFailures: 2 }, { ok: true })
    expect(decision).toEqual({ ok: true, consecutiveHealthFailures: 0, deactivate: false })
  })

  it('increments the counter on a transient failure but never deactivates', () => {
    const decision = decideHealthUpdate({ state: 'connected', consecutiveHealthFailures: 5 }, { ok: false, classification: 'transient', errorCode: 'dapta_unavailable' })
    expect(decision.consecutiveHealthFailures).toBe(6)
    expect(decision.deactivate).toBe(false)
  })

  it('increments the counter on an auth failure but does not deactivate before the threshold', () => {
    const decision = decideHealthUpdate({ state: 'connected', consecutiveHealthFailures: 1 }, { ok: false, classification: 'auth', errorCode: 'invalid_key' })
    expect(decision.consecutiveHealthFailures).toBe(2)
    expect(decision.deactivate).toBe(false)
  })

  it('deactivates once consecutive auth failures reach the threshold on an active connection', () => {
    const decision = decideHealthUpdate({ state: 'connected', consecutiveHealthFailures: 2 }, { ok: false, classification: 'auth', errorCode: 'invalid_key' })
    expect(decision.consecutiveHealthFailures).toBe(3)
    expect(decision.deactivate).toBe(true)
  })

  it('never deactivates a connection that is not currently connected (already expired/revoked/pending/failed)', () => {
    for (const state of ['expired', 'revoked', 'pending', 'failed']) {
      const decision = decideHealthUpdate({ state, consecutiveHealthFailures: 5 }, { ok: false, classification: 'auth', errorCode: 'invalid_key' })
      expect(decision.deactivate, `state=${state} should never be re-deactivated by a health check`).toBe(false)
    }
  })

  it('a single transient failure never counts toward the auth-deactivation threshold, even after many', () => {
    let current = { state: 'connected', consecutiveHealthFailures: 0 }
    for (let i = 0; i < 10; i++) {
      const decision = decideHealthUpdate(current, { ok: false, classification: 'transient', errorCode: 'dapta_unavailable' })
      current = { state: 'connected', consecutiveHealthFailures: decision.consecutiveHealthFailures }
      expect(decision.deactivate).toBe(false)
    }
  })
})
