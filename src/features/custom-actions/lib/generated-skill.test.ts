import { describe, expect, it } from 'vitest'
import { buildGeneratedActionSkill } from './generated-skill'

describe('buildGeneratedActionSkill', () => {
  it('creates a deterministic, public-only Skill plan for the job handoff', () => {
    const skill = buildGeneratedActionSkill({ id: 'send_leadership_update', name: 'Send leadership update', provider: 'Slack' }, ['operator', 'operator'])
    expect(skill).toMatchObject({ id: 'action-send-leadership-update', equipAgentIds: ['operator'], staticToolIds: [] })
    expect(JSON.stringify(skill)).not.toMatch(/https?:|endpoint|payload|template|secret/i)
  })
})
