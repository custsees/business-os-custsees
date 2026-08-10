import { describe, expect, it } from 'vitest'
import { redactChatConnectionSecret } from './connection-secret-guard'

describe('chat Connection secret guard', () => {
  it('redacts a recognized provider webhook before browser persistence', () => {
    expect(redactChatConnectionSecret('Use https://hooks.slack.com/services/T000/B000/secret now.'))
      .toBe('Use [WEBHOOK URL REDACTED] now.')
  })

  it('does not block ordinary URLs', () => {
    expect(redactChatConnectionSecret('Read https://example.com/guide')).toBe('Read https://example.com/guide')
  })

  it.each([
    'https://hooks.slack.com/services/T000/B000/secret',
    'https://discord.com/api/webhooks/123/secret',
    'https://hooks.zapier.com/hooks/catch/123/secret/',
    'https://hook.us1.make.com/secret',
  ])('removes each launch-provider credential before it can enter browser state: %s', (endpoint) => {
    expect(redactChatConnectionSecret(`Use ${endpoint}`)).toBe('Use [WEBHOOK URL REDACTED]')
  })
})
