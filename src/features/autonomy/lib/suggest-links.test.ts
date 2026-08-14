import { describe, expect, it } from 'vitest'
import { suggestLinks } from './suggest-links'
import type { Job } from '../data'
import type { DeckInventory } from '@/features/deck/types'

const job = {
  id: 'weekly-summary', name: 'Weekly leadership summary', group: 'Operations', what_it_does: 'Send a leadership summary every week', blueprint_name: null, department: 'operations',
} as Job

const inventory = {
  scannedAt: '2026-08-10T00:00:00.000Z', transcriptsAvailable: true, skills: [], agents: [], crons: [], sessions: [], toolUsage: [],
  customActions: [
    { id: 'send_leadership_summary', name: 'Send leadership summary', description: 'Send a weekly leadership summary', provider: 'slack', state: 'active', isActive: true, directAgentIds: [], usedBySkills: [], originJobId: null, generatedSkillId: null, generatedCronId: null, invocations: 0, lastUsedAt: null, lastUseOk: null },
    { id: 'old_summary', name: 'Old leadership summary', description: 'Old summary', provider: 'slack', state: 'revoked', isActive: false, directAgentIds: [], usedBySkills: [], originJobId: null, generatedSkillId: null, generatedCronId: null, invocations: 0, lastUsedAt: null, lastUseOk: null },
  ],
} as DeckInventory

describe('suggestLinks with Connected Actions', () => {
  it('suggests an active Action as tool evidence and leaves inactive drift out of suggestions', () => {
    const suggested = suggestLinks(job, inventory)
    expect(suggested).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'tool', ref: 'send_leadership_summary' })]))
    expect(suggested.find((item) => item.ref === 'old_summary')).toBeUndefined()
  })
})

describe('suggestLinks with remote MCP tools (dapta-mcp-integration PRP 06)', () => {
  const knowledgeBaseJob = {
    id: 'operations--context-maintenance', name: 'Context maintenance', group: 'Operations',
    what_it_does: 'Keep the company knowledge base current', blueprint_name: 'Company knowledge base', department: 'operations',
  } as Job

  const inventoryWithMcp = {
    ...inventory,
    customActions: [],
    mcpConnections: [
      {
        id: 'dapta', provider: 'dapta', displayName: 'Dapta', state: 'active', packIds: ['guidance'],
        allowedTools: [
          { qualifiedName: 'mcp__dapta__get_guidance', bareName: 'get_guidance', policy: 'safe_read', invocations: 0, lastUsedAt: null },
          { qualifiedName: 'mcp__dapta__list_agents', bareName: 'list_agents', policy: 'safe_read', invocations: 0, lastUsedAt: null },
        ],
        directAgentIds: [], usedBySkills: [], effectiveToolCountByAgentId: {},
      },
    ],
  } as DeckInventory

  it('suggests a granted MCP tool via ordinary fuzzy overlap', () => {
    // tokenize() treats an underscore as a word character, so the bare tool
    // name 'list_agents' only overlaps a job whose own text contains that
    // exact token — not a looser "list" + "agents" substring match.
    const job2 = { id: 'weekly-summary', name: 'list_agents weekly digest', group: 'Operations', what_it_does: 'Runs list_agents every week', blueprint_name: null, department: 'operations' } as Job
    const suggested = suggestLinks(job2, inventoryWithMcp)
    expect(suggested).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'tool', ref: 'mcp__dapta__list_agents' })]))
  })

  it('boosts a blueprint-equipment-mapped tool to the top even with weak fuzzy overlap', () => {
    const suggested = suggestLinks(knowledgeBaseJob, inventoryWithMcp)
    expect(suggested[0]).toMatchObject({ kind: 'tool', ref: 'mcp__dapta__get_guidance' })
  })

  it('never suggests an equipment-mapped tool the connection does not actually grant', () => {
    const noToolsInventory = { ...inventoryWithMcp, mcpConnections: [{ ...inventoryWithMcp.mcpConnections![0], allowedTools: [] }] } as DeckInventory
    const suggested = suggestLinks(knowledgeBaseJob, noToolsInventory)
    expect(suggested.find((s) => s.ref === 'mcp__dapta__get_guidance')).toBeUndefined()
  })
})
