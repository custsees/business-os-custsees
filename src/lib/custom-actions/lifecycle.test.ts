import { describe, expect, it } from 'vitest'
import { deriveLifecycleState } from './state'
import { actionOperationStatusFromResponse } from '@/features/custom-actions/lib/operation-status'

const current = { endpointConfigured: true, isActive: false, revokedAt: null, definitionVersion: 2, lastTestedVersion: 2, lastTestOk: true }

describe('Connected Action lifecycle truth table', () => {
  it.each([
    [{ ...current, isActive: true }, 'active'],
    [{ ...current, definitionVersion: 3 }, 'stale'],
    [{ ...current, lastTestOk: false }, 'test_failed'],
    [{ ...current, endpointConfigured: false }, 'connection_needed'],
    [{ ...current, revokedAt: '2026-08-10T00:00:00.000Z' }, 'revoked'],
    [{ ...current, offline: true }, 'offline'],
    [{ ...current, rateLimited: true }, 'rate_limited'],
    [{ ...current, partiallyActivated: true }, 'partially_activated'],
  ] as const)('derives %s only from current lifecycle facts', (facts, expected) => {
    expect(deriveLifecycleState(facts)).toBe(expected)
  })

  it('keeps reload and cron-pause uncertainty distinct from a completed lifecycle state', () => {
    expect(actionOperationStatusFromResponse(200, { reloadPending: true })).toBe('reload_pending')
    expect(actionOperationStatusFromResponse(207, { cronPausePending: true })).toBe('cron_pause_pending')
    expect(actionOperationStatusFromResponse(207, { status: 'partially_activated' })).toBe('partial_activation')
  })
})
