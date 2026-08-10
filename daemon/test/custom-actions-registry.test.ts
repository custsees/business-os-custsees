import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveEffectiveCustomActionIds } from '../src/agent/action-grants.js'
import { actionDefinitionsForTurn } from '../src/agent/action-mount.js'

const catalog = new Map([
  ['send_update', { id: 'send_update', name: 'Send update', description: '', provider: 'slack', inputParams: [] }],
  ['send_digest', { id: 'send_digest', name: 'Send digest', description: '', provider: 'discord', inputParams: [] }],
])

test('Connected Action grants are direct-or-Skill, deduplicated, and never inferred from unrestricted static tools', () => {
  assert.deepEqual(resolveEffectiveCustomActionIds({ directCustomActionIds: [], resolvedSkillToolIds: [] }, new Set(catalog.keys())), [])
  assert.deepEqual(resolveEffectiveCustomActionIds({ directCustomActionIds: ['send_update'], resolvedSkillToolIds: [] }, new Set(catalog.keys())), ['send_update'])
  assert.deepEqual(resolveEffectiveCustomActionIds({ directCustomActionIds: [], resolvedSkillToolIds: ['send_digest'] }, new Set(catalog.keys())), ['send_digest'])
  assert.deepEqual(resolveEffectiveCustomActionIds({ directCustomActionIds: ['send_update'], resolvedSkillToolIds: ['send_update', 'send_digest'] }, new Set(catalog.keys())), ['send_update', 'send_digest'])
})

test('inactive, missing, or cached-unknown Actions are management drift, not daemon runtime tools', () => {
  assert.deepEqual(resolveEffectiveCustomActionIds({ directCustomActionIds: ['revoked_action'], resolvedSkillToolIds: ['missing_action'] }, new Set(catalog.keys())), [])
  assert.deepEqual(resolveEffectiveCustomActionIds({ directCustomActionIds: ['send_update'], resolvedSkillToolIds: [] }, new Set()), [])
})

test('only a trusted app or scheduler execution context mounts the resolved Action tools', () => {
  assert.deepEqual(actionDefinitionsForTurn(undefined, ['send_update'], catalog), [])
  assert.deepEqual(actionDefinitionsForTurn({ source: 'agent', actor: { kind: 'user' } }, ['send_update', 'missing'], catalog).map((action) => action.id), ['send_update'])
})
