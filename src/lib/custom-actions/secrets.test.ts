import { describe, expect, it } from 'vitest'
import { containsRecognizedConnectionSecret, redactRecognizedConnectionSecrets } from './secrets'

describe('recognized Connection secret guard', () => {
  it('recognizes launch provider webhook forms without treating ordinary URLs as secrets', () => {
    expect(containsRecognizedConnectionSecret('https://hooks.slack.com/services/T000/B000/token')).toBe(true)
    expect(containsRecognizedConnectionSecret('https://discord.com/api/webhooks/123/token')).toBe(true)
    expect(containsRecognizedConnectionSecret('https://hooks.zapier.com/hooks/catch/123/abc/')).toBe(true)
    expect(containsRecognizedConnectionSecret('https://hook.us1.make.com/abcdef')).toBe(true)
    expect(containsRecognizedConnectionSecret('https://example.com/docs/webhooks')).toBe(false)
  })

  it('redacts recognized values without echoing them', () => {
    const value = 'Webhook: https://hooks.slack.com/services/T000/B000/token'
    expect(redactRecognizedConnectionSecrets(value)).toBe('Webhook: [WEBHOOK URL REDACTED]')
  })
})
