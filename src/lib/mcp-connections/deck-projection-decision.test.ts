import { describe, expect, it } from 'vitest'
import { projectMcpConnectionsForDeck, type AgentGrantForProjection, type McpConnectionForProjection } from './deck-projection-decision'

function connection(overrides: Partial<McpConnectionForProjection> = {}): McpConnectionForProjection {
  return {
    id: 'dapta',
    provider: 'dapta',
    displayName: 'Dapta',
    serverName: 'dapta',
    allowedTools: ['list_agents', 'get_guidance'],
    toolPolicyMap: { list_agents: 'safe_read', get_guidance: 'safe_read' },
    consecutiveHealthFailures: 0,
    lastHealthOk: true,
    configurationReviewRequired: false,
    usage: { count: 5, limit: 200 },
    ...overrides,
  }
}

function agent(overrides: Partial<AgentGrantForProjection> = {}): AgentGrantForProjection {
  return { id: 'sales-agent', mcpConnectionIds: ['dapta'], visibleToRoles: ['owner', 'admin'], mcpToolGrants: {}, ...overrides }
}

describe('projectMcpConnectionsForDeck', () => {
  it('builds qualified names from serverName + bare tool name, and never exceeds allowedTools', () => {
    const out = projectMcpConnectionsForDeck([connection()], [agent()], new Map())
    expect(out).toHaveLength(1)
    expect(out[0].allowedTools.map((t) => t.qualifiedName)).toEqual(['mcp__dapta__list_agents', 'mcp__dapta__get_guidance'])
    expect(out[0].allowedTools.map((t) => t.bareName)).toEqual(['list_agents', 'get_guidance'])
  })

  it('pulls invocations/lastUsedAt from the usage map, defaulting to zero/null when never called', () => {
    const usage = new Map([['dapta', new Map([['list_agents', { count: 7, lastUsedAt: '2026-08-14T00:00:00Z' }]])]])
    const out = projectMcpConnectionsForDeck([connection()], [agent()], usage)
    const listAgents = out[0].allowedTools.find((t) => t.bareName === 'list_agents')!
    const guidance = out[0].allowedTools.find((t) => t.bareName === 'get_guidance')!
    expect(listAgents).toMatchObject({ invocations: 7, lastUsedAt: '2026-08-14T00:00:00Z' })
    expect(guidance).toMatchObject({ invocations: 0, lastUsedAt: null })
  })

  it('directAgentIds includes every agent granted this connection for the default (owner/admin) view', () => {
    const out = projectMcpConnectionsForDeck(
      [connection()],
      [agent({ id: 'a1' }), agent({ id: 'a2', visibleToRoles: ['owner', 'admin', 'member'] }), agent({ id: 'a3', mcpConnectionIds: ['some-other-connection'] })],
      new Map(),
    )
    expect(out[0].directAgentIds.sort()).toEqual(['a1', 'a2'])
  })

  it('member view trims directAgentIds to member-visible agents only', () => {
    const out = projectMcpConnectionsForDeck(
      [connection()],
      [agent({ id: 'owner-only', visibleToRoles: ['owner', 'admin'] }), agent({ id: 'member-visible', visibleToRoles: ['owner', 'admin', 'member'] })],
      new Map(),
      { visibleToRole: 'member' },
    )
    expect(out[0].directAgentIds).toEqual(['member-visible'])
  })

  it('member view drops a connection entirely when no granted agent is member-visible', () => {
    const out = projectMcpConnectionsForDeck(
      [connection()],
      [agent({ id: 'owner-only', visibleToRoles: ['owner', 'admin'] })],
      new Map(),
      { visibleToRole: 'member' },
    )
    expect(out).toEqual([])
  })

  it('state is "warning" on health degradation, review-required, or rate-limit exhaustion, else "active"', () => {
    expect(projectMcpConnectionsForDeck([connection()], [agent()], new Map())[0].state).toBe('active')
    expect(projectMcpConnectionsForDeck([connection({ consecutiveHealthFailures: 1, lastHealthOk: false })], [agent()], new Map())[0].state).toBe('warning')
    expect(projectMcpConnectionsForDeck([connection({ configurationReviewRequired: true })], [agent()], new Map())[0].state).toBe('warning')
    expect(projectMcpConnectionsForDeck([connection({ usage: { count: 200, limit: 200 } })], [agent()], new Map())[0].state).toBe('warning')
  })

  it('packIds is only ever populated for the dapta provider', () => {
    const daptaOut = projectMcpConnectionsForDeck(
      [connection({ allowedTools: ['get_guidance', 'docs_search', 'docs_search_code', 'docs_get_page', 'docs_get_section_pages', 'docs_list_sections'] })],
      [agent()],
      new Map(),
    )
    expect(daptaOut[0].packIds).toContain('guidance')

    const otherProviderOut = projectMcpConnectionsForDeck(
      [connection({ id: 'other', provider: 'composio', serverName: 'other', allowedTools: ['GMAIL_SEND_EMAIL'], toolPolicyMap: { GMAIL_SEND_EMAIL: 'direct_effect' } })],
      [agent({ mcpConnectionIds: ['other'] })],
      new Map(),
    )
    expect(otherProviderOut[0].packIds).toEqual([])
  })

  it('usedBySkills matches a skill that declares the qualified tool name, deduplicated', () => {
    const out = projectMcpConnectionsForDeck([connection()], [agent()], new Map(), {
      skills: [
        { name: 'sales-ops', category: 'general', tools: ['mcp__dapta__list_agents'], prompt: '', source: 'custom', usedByAgents: [], invocations: 0, lastInvokedAt: null },
        { name: 'sales-ops-dup', category: 'general', tools: ['mcp__dapta__list_agents'], prompt: '', source: 'custom', usedByAgents: [], invocations: 0, lastInvokedAt: null },
      ],
    })
    expect(out[0].usedBySkills.sort()).toEqual(['sales-ops', 'sales-ops-dup'])
  })

  it('defaults an unpolicied selected tool to safe_read rather than throwing', () => {
    const out = projectMcpConnectionsForDeck(
      [connection({ toolPolicyMap: {} })],
      [agent()],
      new Map(),
    )
    expect(out[0].allowedTools.every((t) => t.policy === 'safe_read')).toBe(true)
  })

  it('effectiveToolCountByAgentId is the full workspace count for an agent with no narrowing (undefined ⇒ all)', () => {
    const out = projectMcpConnectionsForDeck([connection()], [agent({ id: 'a1' })], new Map())
    expect(out[0].effectiveToolCountByAgentId).toEqual({ a1: 2 })
  })

  it('effectiveToolCountByAgentId reflects a narrowed per-agent grant, intersected with the workspace ceiling', () => {
    const out = projectMcpConnectionsForDeck(
      [connection()],
      [agent({ id: 'a1', mcpToolGrants: { dapta: ['list_agents'] } })],
      new Map(),
    )
    expect(out[0].effectiveToolCountByAgentId).toEqual({ a1: 1 })
  })

  it('effectiveToolCountByAgentId drops a grant naming a tool the workspace no longer enables, same intersection rule as everywhere else', () => {
    const out = projectMcpConnectionsForDeck(
      [connection()],
      [agent({ id: 'a1', mcpToolGrants: { dapta: ['list_agents', 'some_retired_tool'] } })],
      new Map(),
    )
    expect(out[0].effectiveToolCountByAgentId).toEqual({ a1: 1 })
  })

  it('effectiveToolCountByAgentId has one independent entry per granted agent', () => {
    const out = projectMcpConnectionsForDeck(
      [connection()],
      [agent({ id: 'a1' }), agent({ id: 'a2', mcpToolGrants: { dapta: [] } })],
      new Map(),
    )
    expect(out[0].effectiveToolCountByAgentId).toEqual({ a1: 2, a2: 0 })
  })

  it('effectiveToolCountByAgentId only carries entries for the same role-filtered set as directAgentIds — never leaks an owner-only agent\'s grant size to a member view', () => {
    const out = projectMcpConnectionsForDeck(
      [connection()],
      [agent({ id: 'owner-only', visibleToRoles: ['owner', 'admin'] }), agent({ id: 'member-visible', visibleToRoles: ['owner', 'admin', 'member'] })],
      new Map(),
      { visibleToRole: 'member' },
    )
    expect(Object.keys(out[0].effectiveToolCountByAgentId)).toEqual(['member-visible'])
  })
})
