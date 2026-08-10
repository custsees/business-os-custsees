import test from 'node:test'
import assert from 'node:assert/strict'
import type { PublicCustomAction } from '../src/agent/custom-actions-config.js'

const { customActionInvocationPayload } = await import('../src/agent/custom-actions.js')
const { actionDefinitionsForTurn } = await import('../src/agent/action-mount.js')

const catalog = new Map<string, PublicCustomAction>([
  ['send_update', { id: 'send_update', name: 'Send update', description: 'Send one approved update.', provider: 'slack', inputParams: [{ name: 'message', label: 'Message', description: 'Body', type: 'text', required: true }] }],
])

test('each Connected Action invocation preserves its strict app-owned identity, source, and actor', () => {
  const invocation = customActionInvocationPayload('send_update', { message: 'Approved update' }, { agentId: 'operator', source: 'agent', actor: { kind: 'user', userId: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65' } }, '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65')
  assert.deepEqual(invocation, {
    actionId: 'send_update', args: { message: 'Approved update' }, agentId: 'operator', invocationId: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65', source: 'agent', actor: { kind: 'user', userId: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65' },
  })
})

test('scheduler and delegated channel turns retain their distinct app authorization contexts', () => {
  const cron = customActionInvocationPayload('send_update', {}, { agentId: 'operator', source: 'cron', actor: { kind: 'system', reason: 'cron' } }, '11111111-1111-4111-8111-111111111111')
  const channel = customActionInvocationPayload('send_update', {}, { agentId: 'operator', source: 'agent', actor: { kind: 'channel', channel: 'telegram' } }, '22222222-2222-4222-8222-222222222222')
  assert.deepEqual(cron.actor, { kind: 'system', reason: 'cron' })
  assert.equal(cron.source, 'cron')
  assert.deepEqual(channel.actor, { kind: 'channel', channel: 'telegram' })
  assert.equal(channel.source, 'agent')
})

test('ephemeral synthesis or Deck Recall has no Action definitions, while one trusted turn receives only its resolved Action', () => {
  assert.deepEqual(actionDefinitionsForTurn(undefined, ['send_update'], catalog), [])
  assert.deepEqual(actionDefinitionsForTurn({ source: 'agent', actor: { kind: 'user' } }, ['send_update'], catalog).map((action) => action.id), ['send_update'])
})
