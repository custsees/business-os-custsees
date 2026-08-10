import { describe, expect, it } from 'vitest'
import { buildAgentsGraph, mapNodeHref } from './graph-model'
import type { DeckInventory } from '../types'

const labels = {
  sessions: 'Sessions', invocations: 'Uses', unassigned: 'Unassigned', default: 'Default',
  actionActive: 'Active Action', actionInactive: 'Needs reconnection',
  actionLastUseOk: 'Last use succeeded', actionLastUseFailed: 'Last use needs attention', actionNotUsed: 'Not used yet',
  actionOriginJob: (id: string) => `From job: ${id}`,
  actionGeneratedSkill: (id: string) => `Generated Skill: ${id}`,
  actionGeneratedSchedule: (id: string) => `Generated schedule: ${id}`,
}

function inventory(): DeckInventory {
  return {
    scannedAt: '2026-08-10T00:00:00.000Z', transcriptsAvailable: true, crons: [], sessions: [], toolUsage: [],
    agents: [{ id: 'operator', name: 'Operator', model: 'model', effort: 'high', isDefault: true, personaExcerpt: '', skills: ['updates'], tools: [], canDelegateTo: [], sessions: 1, lastActiveAt: null }],
    skills: [{ name: 'updates', description: '', category: 'ops', tools: [], prompt: '', source: 'custom', usedByAgents: ['operator'], invocations: 2, lastInvokedAt: null }],
    customActions: [
      { id: 'send-update', name: 'Send update', description: '', provider: 'Slack', state: 'active', isActive: true, directAgentIds: ['operator'], usedBySkills: ['updates'], originJobId: null, generatedSkillId: null, generatedCronId: null, invocations: 4, lastUsedAt: null, lastUseOk: true },
      { id: 'old-hook', name: 'Old hook', description: '', provider: 'Webhook', state: 'revoked', isActive: false, directAgentIds: [], usedBySkills: [], originJobId: null, generatedSkillId: null, generatedCronId: null, invocations: 0, lastUsedAt: null, lastUseOk: false },
    ],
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
