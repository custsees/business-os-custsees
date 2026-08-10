import { describe, expect, it } from 'vitest'
import { parseActionSetupContext } from './setup-params'

describe('parseActionSetupContext', () => {
  it('keeps only recognized, capped, non-secret setup intent', () => {
    const context = parseActionSetupContext(new URLSearchParams({
      outcome: 'Send weekly leadership update', provider: 'slack', agent: 'operator', job: 'weekly-summary', schedule: 'recurring', actionId: 'send_weekly_update',
    }))
    expect(context).toEqual({ outcome: 'Send weekly leadership update', provider: 'slack', agentId: 'operator', originJobId: 'weekly-summary', scheduleIntent: true, returnTo: null, actionId: 'send_weekly_update' })
  })

  it('drops unknown providers, oversized fields, and secret-bearing values', () => {
    const context = parseActionSetupContext(new URLSearchParams({
      outcome: 'https://hooks.slack.com/services/a/b/c', provider: 'not-real', agent: 'x'.repeat(121), job: 'https://discord.com/api/webhooks/a/b',
    }))
    expect(context).toEqual({ outcome: '', provider: null, agentId: null, originJobId: null, scheduleIntent: false, returnTo: null, actionId: null })
  })

  it('caps every public value, rejects secret action identifiers, and does not infer a schedule', () => {
    const context = parseActionSetupContext(new URLSearchParams({
      provider: 'slack'.repeat(31),
      actionId: 'https://hooks.slack.com/services/T000/B000/secret',
      schedule: 'daily',
      return: '/settings',
    }))
    expect(context).toEqual({ outcome: '', provider: null, agentId: null, originJobId: null, scheduleIntent: false, returnTo: null, actionId: null })
  })

  it('rejects malformed stale identifiers without rejecting an otherwise usable setup handoff', () => {
    const context = parseActionSetupContext(new URLSearchParams({
      outcome: 'Send an approved update', provider: 'slack', agent: 'operator', job: 'weekly-summary', actionId: '../stale',
    }))
    expect(context).toMatchObject({ outcome: 'Send an approved update', provider: 'slack', agentId: 'operator', originJobId: 'weekly-summary', actionId: null })
  })

  it('accepts only the short internal return tokens', () => {
    expect(parseActionSetupContext(new URLSearchParams({ return: '/autonomia' })).returnTo).toBe('/autonomia')
    expect(parseActionSetupContext(new URLSearchParams({ return: 'https://example.invalid' })).returnTo).toBeNull()
  })
})
