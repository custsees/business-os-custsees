import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parsePublicCustomAction } from '../src/agent/custom-actions-config.js'

const action = { id: 'send_update', name: 'Send update', description: 'Send one update.', provider: 'slack', inputParams: [{ name: 'message', label: 'Message', description: 'Body', type: 'text', required: true }] }

test('public Action parser accepts only the safe daemon schema', () => {
  assert.deepEqual(parsePublicCustomAction(action), action)
  assert.equal(parsePublicCustomAction({ ...action, endpoint: 'https://hooks.slack.com/services/a/b/c' }), null)
  assert.equal(parsePublicCustomAction({ ...action, requestTemplate: { text: '{{message}}' } }), null)
  assert.equal(parsePublicCustomAction({ ...action, inputParams: [{ ...action.inputParams[0], sample: 'secret' }] }), null)
  assert.equal(parsePublicCustomAction({ ...action, description: 'Send to https://hooks.slack.com/services/T000/B000/sentinel' }), null)
  assert.equal(parsePublicCustomAction({ ...action, inputParams: [{ ...action.inputParams[0], label: 'https://discord.com/api/webhooks/123/sentinel' }] }), null)
})
