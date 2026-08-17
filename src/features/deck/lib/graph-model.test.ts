import { describe, expect, it } from 'vitest'
import { buildAgentsGraph, mapNodeHref } from './graph-model'
import type { DeckInventory, DeckMcpConnectionInfo } from '../types'

const labels = {
  sessions: 'Sessions', invocations: 'Uses', unassigned: 'Unassigned', default: 'Default',
  actionActive: 'Active Action', actionInactive: 'Needs reconnection',
  actionLastUseOk: 'Last use succeeded', actionLastUseFailed: 'Last use needs attention', actionNotUsed: 'Not used yet',
  actionOriginJob: (id: string) => `From job: ${id}`,
  actionGeneratedSkill: (id: string) => `Generated Skill: ${id}`,
  actionGeneratedSchedule: (id: string) => `Generated schedule: ${id}`,
  connectionGrantedTo: (count: number) => `Granted to ${count} agent(s)`,
  connectionUngranted: 'No agent holds this connection',
  connectionWarning: 'Needs attention',
  connectionToolCount: (count: number) => `${count} tool(s)`,
}

function inventory(overrides: Partial<DeckInventory> = {}): DeckInventory {
  return {
    scannedAt: '2026-08-10T00:00:00.000Z', transcriptsAvailable: true, crons: [], sessions: [], toolUsage: [],
    agents: [{ id: 'operator', name: 'Operator', model: 'model', effort: 'high', isDefault: true, personaExcerpt: '', skills: ['updates'], tools: [], canDelegateTo: [], sessions: 1, lastActiveAt: null }],
    skills: [{ name: 'updates', description: '', category: 'ops', tools: [], prompt: '', source: 'custom', usedByAgents: ['operator'], invocations: 2, lastInvokedAt: null }],
    customActions: [
      { id: 'send-update', name: 'Send update', description: '', provider: 'Slack', state: 'active', isActive: true, directAgentIds: ['operator'], usedBySkills: ['updates'], originJobId: null, generatedSkillId: null, generatedCronId: null, invocations: 4, lastUsedAt: null, lastUseOk: true },
      { id: 'old-hook', name: 'Old hook', description: '', provider: 'Webhook', state: 'revoked', isActive: false, directAgentIds: [], usedBySkills: [], originJobId: null, generatedSkillId: null, generatedCronId: null, invocations: 0, lastUsedAt: null, lastUseOk: false },
    ],
    ...overrides,
  }
}

describe('buildAgentsGraph Connected Actions', () => {
  it('projects direct Agent and Skill relationships without setup details', () => {
    const graph = buildAgentsGraph(inventory(), labels)
    expect(graph.nodes).toContainEqual(expect.objectContaining({ id: 'action:send-update', kind: 'action', dimmed: false }))
    expect(graph.links).toEqual(expect.arrayContaining([
      expect.objectContaining({ source: 'agent:operator', target: 'action:send-update' }),
      expect.objectContaining({ source: 'skill:updates', target: 'action:send-update' }),
    ]))
    expect(JSON.stringify(graph)).not.toMatch(/endpoint|payload|template|secret/i)
  })

  it('shows inactive, unlinked Actions as recoverable drift through the unassigned hub', () => {
    const graph = buildAgentsGraph(inventory(), labels)
    expect(graph.nodes).toContainEqual(expect.objectContaining({ id: 'action:old-hook', dimmed: true }))
    expect(graph.links).toContainEqual(expect.objectContaining({ source: 'hub:unassigned', target: 'action:old-hook' }))
  })

  it('routes an Action node to the single Integrations management home', () => {
    expect(mapNodeHref('action:send-update')).toBe('/capabilities?tab=integrations')
    expect(mapNodeHref('hub:unassigned')).toBeNull()
  })
})

describe('buildAgentsGraph MCP connections', () => {
  function connection(overrides: Partial<DeckMcpConnectionInfo> = {}): DeckMcpConnectionInfo {
    return {
      id: 'dapta', provider: 'dapta', displayName: 'Dapta', state: 'active' as const, packIds: [],
      allowedTools: [
        { qualifiedName: 'mcp__dapta__list_agents', bareName: 'list_agents', policy: 'safe_read', invocations: 0, lastUsedAt: null },
        { qualifiedName: 'mcp__dapta__get_guidance', bareName: 'get_guidance', policy: 'safe_read', invocations: 0, lastUsedAt: null },
      ],
      directAgentIds: ['operator'],
      usedBySkills: [],
      effectiveToolCountByAgentId: { operator: 2 },
      ...overrides,
    }
  }

  it('renders a connection node and an agent→connection edge labelled with the effective tool count', () => {
    const graph = buildAgentsGraph(inventory({ mcpConnections: [connection()] }), labels)
    expect(graph.nodes).toContainEqual(expect.objectContaining({ id: 'connection:dapta', kind: 'connection', dimmed: false }))
    expect(graph.links).toContainEqual(expect.objectContaining({ source: 'agent:operator', target: 'connection:dapta', label: '2 tool(s)' }))
  })

  it('uses the EFFECTIVE (narrowed) count, never the raw workspace allowedTools count, when they differ', () => {
    const graph = buildAgentsGraph(
      inventory({ mcpConnections: [connection({ effectiveToolCountByAgentId: { operator: 1 } })] }),
      labels,
    )
    // A narrowed grant must never be labelled with the bigger workspace count.
    const edge = graph.links.find((l) => l.target === 'connection:dapta')
    expect(edge?.label).toBe('1 tool(s)')
  })

  it('renders a connection no agent holds as visibly dimmed, not absent', () => {
    const graph = buildAgentsGraph(inventory({ mcpConnections: [connection({ directAgentIds: [], effectiveToolCountByAgentId: {} })] }), labels)
    expect(graph.nodes).toContainEqual(expect.objectContaining({ id: 'connection:dapta', dimmed: true }))
    expect(graph.links.some((l) => l.target === 'connection:dapta')).toBe(false)
  })

  it('renders two agents holding the same connection with independently different edge labels', () => {
    const twoAgentInventory = inventory({
      agents: [
        { id: 'operator', name: 'Operator', model: 'model', effort: 'high', isDefault: true, personaExcerpt: '', skills: [], tools: [], canDelegateTo: [], sessions: 1, lastActiveAt: null },
        { id: 'finance', name: 'Finance', model: 'model', effort: 'high', isDefault: false, personaExcerpt: '', skills: [], tools: [], canDelegateTo: [], sessions: 1, lastActiveAt: null },
      ],
      customActions: [],
      mcpConnections: [connection({ directAgentIds: ['operator', 'finance'], effectiveToolCountByAgentId: { operator: 2, finance: 1 } })],
    })
    const graph = buildAgentsGraph(twoAgentInventory, labels)
    expect(graph.links.find((l) => l.source === 'agent:operator' && l.target === 'connection:dapta')?.label).toBe('2 tool(s)')
    expect(graph.links.find((l) => l.source === 'agent:finance' && l.target === 'connection:dapta')?.label).toBe('1 tool(s)')
  })

  it('does not render anything for an absent mcpConnections field (pre-PRP-06 payload)', () => {
    const graph = buildAgentsGraph(inventory(), labels)
    expect(graph.nodes.some((n) => n.kind === 'connection')).toBe(false)
  })

  it('routes a connection node to the MCP tab, with the Dapta deep-link param only for dapta itself', () => {
    expect(mapNodeHref('connection:dapta')).toBe('/capabilities?tab=mcp&provider=dapta')
    expect(mapNodeHref('connection:gmail')).toBe('/capabilities?tab=mcp')
  })
})
