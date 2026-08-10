import { describe, expect, it } from 'vitest'
import { actionOperationStatusFromResponse } from './operation-status'

describe('actionOperationStatusFromResponse', () => {
  it.each([
    [504, { error: 'ambiguous_delivery' }, 'ambiguous_delivery'],
    [429, { error: 'action_rate_limited' }, 'rate_limited'],
    [200, { reloadPending: true }, 'reload_pending'],
    [200, { cronPausePending: true }, 'cron_pause_pending'],
    [207, { status: 'partially_activated' }, 'partial_activation'],
    [200, {}, null],
  ] as const)('maps %o response metadata to %s', (status, result, expected) => {
    expect(actionOperationStatusFromResponse(status, result)).toBe(expected)
  })
})
