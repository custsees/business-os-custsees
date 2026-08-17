import { describe, expect, it } from 'vitest'
import { projectAgentEquipment } from './agent-equipment-projection'
import type { ToolPolicy } from './types'

const DAPTA_POLICIES: Record<string, ToolPolicy> = {
  LIST_AGENTS: 'safe_read',
  GET_CALL_DETAIL: 'sensitive_read',
  CREATE_AGENT: 'commit',
}
const STRIPE_POLICIES: Record<string, ToolPolicy> = {
  STRIPE_LIST_CHARGES: 'safe_read',
  STRIPE_REFUND: 'direct_effect',
}

const CONNECTIONS = [
  { id: 'dapta', provider: 'dapta', displayName: 'Dapta', allowedTools: ['LIST_AGENTS', 'GET_CALL_DETAIL', 'CREATE_AGENT'], toolPolicyMap: DAPTA_POLICIES, definitionVersion: 3 },
  { id: 'stripe', provider: 'composio', displayName: 'Stripe', allowedTools: ['STRIPE_LIST_CHARGES', 'STRIPE_REFUND'], toolPolicyMap: STRIPE_POLICIES, definitionVersion: 1 },
]

describe('projectAgentEquipment', () => {
  it('projects a held connection with no narrowing as isGranted with grantedTools undefined and effectiveTools = full workspace', () => {
    const result = projectAgentEquipment('finance-agent', ['dapta'], {}, CONNECTIONS)
    const dapta = result.connections.find((c) => c.slug === 'dapta')!
    expect(dapta.isGranted).toBe(true)
    expect(dapta.grantedTools).toBeUndefined()
    expect(dapta.effectiveTools).toEqual(['LIST_AGENTS', 'GET_CALL_DETAIL', 'CREATE_AGENT'])
    expect(dapta.inertTools).toEqual([])
  })

  it('projects an unheld connection as isGranted false with every tool list empty, even the full menu of workspace tools still listed', () => {
    const result = projectAgentEquipment('finance-agent', ['dapta'], {}, CONNECTIONS)
    const stripe = result.connections.find((c) => c.slug === 'stripe')!
    expect(stripe.isGranted).toBe(false)
    expect(stripe.grantedTools).toEqual([])
    expect(stripe.effectiveTools).toEqual([])
    expect(stripe.workspaceTools).toEqual(['STRIPE_LIST_CHARGES', 'STRIPE_REFUND'])
  })

  it('projects a narrowed grant with the intersection and a populated inertTools for a since-removed tool', () => {
    const result = projectAgentEquipment(
      'finance-agent',
      ['dapta'],
      { dapta: ['LIST_AGENTS', 'RETIRED_TOOL'] },
      CONNECTIONS,
    )
    const dapta = result.connections.find((c) => c.slug === 'dapta')!
    expect(dapta.grantedTools).toEqual(['LIST_AGENTS', 'RETIRED_TOOL'])
    expect(dapta.effectiveTools).toEqual(['LIST_AGENTS'])
    expect(dapta.inertTools).toEqual(['RETIRED_TOOL'])
  })

  it('ignores a stale mcp_tool_grants entry for a connection the agent no longer holds', () => {
    const result = projectAgentEquipment('finance-agent', [], { dapta: ['LIST_AGENTS'] }, CONNECTIONS)
    const dapta = result.connections.find((c) => c.slug === 'dapta')!
    expect(dapta.isGranted).toBe(false)
    expect(dapta.effectiveTools).toEqual([])
  })

  it('carries the connection definitionVersion through for the PUT round-trip', () => {
    const result = projectAgentEquipment('finance-agent', ['stripe'], {}, CONNECTIONS)
    expect(result.connections.find((c) => c.slug === 'stripe')!.definitionVersion).toBe(1)
  })
})
