import { describe, expect, it } from 'vitest'
import type { DeckMcpConnectionInfo } from '@/features/deck/types'
import { findMcpToolEvidence, isMcpToolEvidenceNotObserved, isMcpToolLinkDrifted } from './mcp-evidence-drift'

const connections: DeckMcpConnectionInfo[] = [
  {
    id: 'dapta', provider: 'dapta', displayName: 'Dapta', state: 'active', packIds: ['guidance'],
    allowedTools: [
      { qualifiedName: 'mcp__dapta__get_guidance', bareName: 'get_guidance', policy: 'safe_read', invocations: 4, lastUsedAt: '2026-08-14T00:00:00Z' },
      { qualifiedName: 'mcp__dapta__docs_search', bareName: 'docs_search', policy: 'safe_read', invocations: 0, lastUsedAt: null },
    ],
    directAgentIds: ['sales-agent'], usedBySkills: [], effectiveToolCountByAgentId: { 'sales-agent': 2 },
  },
]

describe('findMcpToolEvidence', () => {
  it('finds a granted tool by its qualified name', () => {
    expect(findMcpToolEvidence(connections, 'mcp__dapta__get_guidance')?.tool.bareName).toBe('get_guidance')
  })
  it('returns null for a tool no longer granted', () => {
    expect(findMcpToolEvidence(connections, 'mcp__dapta__list_agents')).toBeNull()
  })
  it('returns null when there are no connections at all', () => {
    expect(findMcpToolEvidence(undefined, 'mcp__dapta__get_guidance')).toBeNull()
  })
})

describe('isMcpToolLinkDrifted', () => {
  it('is false for a tool still granted', () => {
    expect(isMcpToolLinkDrifted(connections, 'mcp__dapta__get_guidance')).toBe(false)
  })
  it('is true for a tool no longer granted (removed by reconfigure or drift)', () => {
    expect(isMcpToolLinkDrifted(connections, 'mcp__dapta__create_voice_agent')).toBe(true)
  })
  it('is true when the whole connection is gone (inactive/disconnected)', () => {
    expect(isMcpToolLinkDrifted([], 'mcp__dapta__get_guidance')).toBe(true)
  })
})

describe('isMcpToolEvidenceNotObserved', () => {
  it('is true for a granted tool with zero invocations', () => {
    expect(isMcpToolEvidenceNotObserved(connections, 'mcp__dapta__docs_search')).toBe(true)
  })
  it('is false for a granted tool that has been invoked', () => {
    expect(isMcpToolEvidenceNotObserved(connections, 'mcp__dapta__get_guidance')).toBe(false)
  })
  it('is false (not drift-classified here) for a tool that is not granted at all', () => {
    expect(isMcpToolEvidenceNotObserved(connections, 'mcp__dapta__list_agents')).toBe(false)
  })
})
