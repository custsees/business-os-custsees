import { describe, expect, it } from 'vitest'
import { mergeInitialDaptaAgentSelection, mergeInitialDaptaToolSelection } from './deep-link-preselection'

const packs = [
  { id: 'meetings', tools: ['get_scheduled_bots', 'get_meeting_statistics'] },
  { id: 'voice-overview', tools: ['list_agents', 'get_call_analytics'] },
]

describe('mergeInitialDaptaToolSelection', () => {
  it('returns the base selection unchanged when no packs are requested', () => {
    expect(mergeInitialDaptaToolSelection(['get_guidance'], packs, [])).toEqual(['get_guidance'])
  })

  it('unions every tool from a requested pack into the base selection', () => {
    const result = mergeInitialDaptaToolSelection(['get_guidance'], packs, ['meetings'])
    expect(result.sort()).toEqual(['get_guidance', 'get_meeting_statistics', 'get_scheduled_bots'].sort())
  })

  it('unions multiple requested packs and dedupes overlap with the base selection', () => {
    const result = mergeInitialDaptaToolSelection(['list_agents'], packs, ['meetings', 'voice-overview'])
    expect(new Set(result)).toEqual(new Set(['list_agents', 'get_call_analytics', 'get_scheduled_bots', 'get_meeting_statistics']))
  })

  it('silently ignores an unknown pack id (deep-link contract: unknown params degrade safely)', () => {
    expect(mergeInitialDaptaToolSelection(['get_guidance'], packs, ['not-a-real-pack'])).toEqual(['get_guidance'])
  })
})

describe('mergeInitialDaptaAgentSelection', () => {
  const agents = [{ id: 'sales-agent', isActive: true }, { id: 'draft-agent', isActive: false }]

  it('returns the base list unchanged when no agent id is given', () => {
    expect(mergeInitialDaptaAgentSelection(['ops-agent'], agents, null)).toEqual(['ops-agent'])
  })

  it('unions a real, active agent id into the base selection', () => {
    expect(mergeInitialDaptaAgentSelection(['ops-agent'], agents, 'sales-agent')).toEqual(['ops-agent', 'sales-agent'])
  })

  it('does not duplicate an agent id already in the base selection', () => {
    expect(mergeInitialDaptaAgentSelection(['sales-agent'], agents, 'sales-agent')).toEqual(['sales-agent'])
  })

  it('drops an agent id that does not resolve to any known agent (unauthorized/garbage ?agent=)', () => {
    expect(mergeInitialDaptaAgentSelection(['ops-agent'], agents, 'not-a-real-agent')).toEqual(['ops-agent'])
  })

  it('drops an agent id that resolves to an inactive agent', () => {
    expect(mergeInitialDaptaAgentSelection(['ops-agent'], agents, 'draft-agent')).toEqual(['ops-agent'])
  })
})
