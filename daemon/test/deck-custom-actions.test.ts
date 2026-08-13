import test from 'node:test'
import assert from 'node:assert/strict'

process.env.OPENCLAW_GATEWAY_TOKEN = process.env.OPENCLAW_GATEWAY_TOKEN || 'test-token'

const { buildCustomActions } = await import('../src/deck/inventory.js')
const { actionDefinitionsForTurn } = await import('../src/agent/action-mount.js')

const action = {
  id: 'send_update', name: 'Send update', description: 'Send an approved update', provider: 'slack', inputParams: [],
}

test('Deck Connected Actions project only public identity, grants, and transcript usage', () => {
  const actions = buildCustomActions(
    [action],
    [{ id: 'operator', directCustomActionIds: ['send_update'], effectiveCustomActionIds: ['send_update'], skills: ['updates'] }],
    new Map([['updates', { name: 'updates', promptFragment: '', tools: ['send_update'], connections: [] }]]),
    [{ tool: 'mcp__business-os__send_update', count: 3, lastUsedAt: '2026-08-10T10:00:00Z', byAgent: { operator: 3 } }],
  )

  assert.deepEqual(actions, [{
    id: 'send_update', name: 'Send update', description: 'Send an approved update', provider: 'slack', state: 'active', isActive: true,
    directAgentIds: ['operator'], usedBySkills: ['updates'], originJobId: null, generatedSkillId: null, generatedCronId: null,
    invocations: 3, lastUsedAt: '2026-08-10T10:00:00Z', lastUseOk: null,
  }])
  assert.doesNotMatch(JSON.stringify(actions), /endpoint|payload|template|inputParams|secret/i)
})

test('Deck treats an empty public Action catalog as empty without attempting an external Action', () => {
  const actions = buildCustomActions([], [], new Map(), [])
  assert.deepEqual(actions, [])
})

test('ephemeral synthesis has zero Connected Actions even for an Agent with grants', () => {
  const catalog = new Map([[action.id, action]])
  assert.deepEqual(actionDefinitionsForTurn(undefined, ['send_update'], catalog), [])
  assert.deepEqual(actionDefinitionsForTurn({ source: 'agent' }, ['send_update'], catalog), [action])
})
