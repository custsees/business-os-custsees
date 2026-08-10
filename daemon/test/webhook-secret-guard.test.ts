import assert from 'node:assert/strict'
import { test } from 'node:test'
import { redactConnectionSecrets } from '../src/security.js'

test('Telegram text/caption/transcript ingress uses the same recognized-webhook redaction while preserving ordinary URLs', () => {
  for (const endpoint of [
    'https://hooks.slack.com/services/T000/B000/secret',
    'https://discord.com/api/webhooks/123/secret',
    'https://hooks.zapier.com/hooks/catch/123/secret/',
    'https://hook.us1.make.com/secret',
  ]) {
    assert.equal(redactConnectionSecrets(`Send this to ${endpoint}`), 'Send this to [WEBHOOK URL REDACTED]')
  }
  assert.equal(redactConnectionSecrets('Read https://example.com/guide'), 'Read https://example.com/guide')
})
