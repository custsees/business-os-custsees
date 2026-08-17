import test from 'node:test'
import assert from 'node:assert/strict'
import { buildDelegationRoster } from '../src/agent/delegation-roster.js'

// Minimal literal fixtures — buildDelegationRoster only reads
// id/name/isActive/isDefault/visibleToRoles/effectiveMcpConnectionIds, so a
// full AgentProfile isn't needed (same convention remote-mcp.test.ts uses).
function agent(overrides: Partial<{
  id: string
  name: string
  isDefault: boolean
  isActive: boolean
  visibleToRoles: string[] | undefined
  effectiveMcpConnectionIds: string[]
}>) {
  return {
    id: 'agent',
    name: 'Agent',
    isDefault: false,
    isActive: true,
    visibleToRoles: ['owner', 'admin', 'member'],
    effectiveMcpConnectionIds: [],
    ...overrides,
  }
}

test('returns "" for a non-default agent', () => {
  const finance = agent({ id: 'finance', isDefault: false, effectiveMcpConnectionIds: ['stripe'] })
  assert.equal(buildDelegationRoster(finance, [finance]), '')
})

test('returns "" when no other active agent has any MCP connection', () => {
  const operator = agent({ id: 'operator', isDefault: true })
  const finance = agent({ id: 'finance', effectiveMcpConnectionIds: [] })
  assert.equal(buildDelegationRoster(operator, [operator, finance]), '')
})

test('lists a teammate\'s name, id, and connections when both are member-visible', () => {
  const operator = agent({ id: 'operator', name: 'Operator', isDefault: true, visibleToRoles: ['owner', 'admin', 'member'] })
  const finance = agent({ id: 'finance', name: 'Finance', visibleToRoles: ['owner', 'admin', 'member'], effectiveMcpConnectionIds: ['stripe', 'dapta'] })
  const roster = buildDelegationRoster(operator, [operator, finance])
  assert.ok(roster.includes('Finance (finance): stripe, dapta'))
})

test('never mentions a teammate less visible than the default agent\'s own audience', () => {
  const operator = agent({ id: 'operator', isDefault: true, visibleToRoles: ['owner', 'admin', 'member'] })
  const ownerOnlyFinance = agent({ id: 'finance', name: 'Finance', visibleToRoles: ['owner', 'admin'], effectiveMcpConnectionIds: ['stripe'] })
  const roster = buildDelegationRoster(operator, [operator, ownerOnlyFinance])
  assert.equal(roster, '', 'a member-reachable default agent must never reveal an owner-only teammate exists')
})

test('mentions a teammate at least as visible as the default agent, even if broader', () => {
  // Not a real state today (nothing is broader than owner+admin+member),
  // but the filter's own logic (superset check) must hold for it anyway.
  const restrictedOperator = agent({ id: 'operator', isDefault: true, visibleToRoles: ['owner'] })
  const finance = agent({ id: 'finance', name: 'Finance', visibleToRoles: ['owner', 'admin', 'member'], effectiveMcpConnectionIds: ['stripe'] })
  const roster = buildDelegationRoster(restrictedOperator, [restrictedOperator, finance])
  assert.ok(roster.includes('Finance'))
})

test('treats an unknown default-agent visibility as the widest audience (safe direction: narrows what gets mentioned)', () => {
  const operatorNoVisibility = agent({ id: 'operator', isDefault: true, visibleToRoles: undefined })
  const memberVisibleFinance = agent({ id: 'finance', name: 'Finance', visibleToRoles: ['owner', 'admin', 'member'], effectiveMcpConnectionIds: ['stripe'] })
  const ownerOnlyBilling = agent({ id: 'billing', name: 'Billing', visibleToRoles: ['owner', 'admin'], effectiveMcpConnectionIds: ['stripe'] })
  const roster = buildDelegationRoster(operatorNoVisibility, [operatorNoVisibility, memberVisibleFinance, ownerOnlyBilling])
  assert.ok(roster.includes('Finance'))
  assert.ok(!roster.includes('Billing'), 'unknown self-visibility must assume the broadest audience, so a narrower teammate stays hidden')
})

test('treats an unknown teammate visibility as maximally restrictive (safe direction: never mentioned)', () => {
  const operator = agent({ id: 'operator', isDefault: true, visibleToRoles: ['owner', 'admin', 'member'] })
  const unknownVisibilityFinance = agent({ id: 'finance', name: 'Finance', visibleToRoles: undefined, effectiveMcpConnectionIds: ['stripe'] })
  const roster = buildDelegationRoster(operator, [operator, unknownVisibilityFinance])
  assert.equal(roster, '')
})

test('excludes an inactive (soft-disabled) agent even if it would otherwise qualify', () => {
  const operator = agent({ id: 'operator', isDefault: true })
  const disabledFinance = agent({ id: 'finance', name: 'Finance', isActive: false, effectiveMcpConnectionIds: ['stripe'] })
  const roster = buildDelegationRoster(operator, [operator, disabledFinance])
  assert.equal(roster, '')
})

test('excludes the default agent itself from its own roster', () => {
  const operator = agent({ id: 'operator', isDefault: true, effectiveMcpConnectionIds: ['gmail'] })
  const roster = buildDelegationRoster(operator, [operator])
  assert.equal(roster, '', 'an agent never delegates to itself')
})

test('truncates a very large roster and says how many were omitted', () => {
  const operator = agent({ id: 'operator', isDefault: true })
  const many = Array.from({ length: 25 }, (_, i) => agent({ id: `agent-${i}`, name: `Agent ${i}`, effectiveMcpConnectionIds: ['gmail'] }))
  const roster = buildDelegationRoster(operator, [operator, ...many])
  const lines = roster.split('\n').filter((line) => line.startsWith('- '))
  assert.equal(lines.length, 20)
  assert.ok(roster.includes('5 más'))
})
