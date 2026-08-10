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
