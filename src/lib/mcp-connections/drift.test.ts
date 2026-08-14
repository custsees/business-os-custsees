import { describe, expect, it } from 'vitest'
import { computeDaptaDrift } from './drift-decision'
import type { DaptaDiscoveredTool } from './providers/dapta/discovery'

function tool(name: string, inputSchemaHash: string, policy: DaptaDiscoveredTool['policy'] = 'safe_read'): DaptaDiscoveredTool {
  return { name, title: name, description: '', inputSchemaHash, policy, packId: null }
}

describe('computeDaptaDrift', () => {
  it('is a no-op when nothing changed', () => {
    const decision = computeDaptaDrift({
      allowedTools: ['list_agents'],
      storedTools: [{ name: 'list_agents', inputSchemaHash: 'h1', policy: 'safe_read' }],
      liveTools: [tool('list_agents', 'h1')],
    })
    expect(decision.changed).toBe(false)
    expect(decision.reviewRequired).toBe(false)
    expect(decision.removedTools).toEqual([])
    expect(decision.nextAllowedTools).toEqual(['list_agents'])
  })

  it('removes a selected tool that no longer exists on the live server', () => {
    const decision = computeDaptaDrift({
      allowedTools: ['list_agents', 'get_guidance'],
      storedTools: [{ name: 'list_agents', inputSchemaHash: 'h1', policy: 'safe_read' }, { name: 'get_guidance', inputSchemaHash: 'h2', policy: 'safe_read' }],
      liveTools: [tool('get_guidance', 'h2')],
    })
    expect(decision.changed).toBe(true)
    expect(decision.removedTools).toEqual(['list_agents'])
    expect(decision.nextAllowedTools).toEqual(['get_guidance'])
  })

  it('removes a selected tool that got reclassified restricted, even though it still exists on the live server', () => {
    const decision = computeDaptaDrift({
      allowedTools: ['get_flow_webhook_url'],
      storedTools: [{ name: 'get_flow_webhook_url', inputSchemaHash: 'h1', policy: 'restricted' }],
      liveTools: [tool('get_flow_webhook_url', 'h1', 'restricted')],
    })
    expect(decision.removedTools).toEqual(['get_flow_webhook_url'])
    expect(decision.nextAllowedTools).toEqual([])
  })

  it('flags a selected tool whose input schema changed for review, and excludes it from nextAllowedTools until reviewed', () => {
    const decision = computeDaptaDrift({
      allowedTools: ['list_agents'],
      storedTools: [{ name: 'list_agents', inputSchemaHash: 'h1', policy: 'safe_read' }],
      liveTools: [tool('list_agents', 'h2')],
    })
    expect(decision.changed).toBe(true)
    expect(decision.reviewRequired).toBe(true)
    expect(decision.schemaChangedSelectedTools).toEqual(['list_agents'])
    expect(decision.nextAllowedTools).toEqual([])
  })

  it('never widens allowed_tools — a newly-discovered tool is not auto-selected even though it is safe_read live', () => {
    const decision = computeDaptaDrift({
      allowedTools: ['list_agents'],
      storedTools: [{ name: 'list_agents', inputSchemaHash: 'h1', policy: 'safe_read' }],
      liveTools: [tool('list_agents', 'h1'), tool('brand_new_tool', 'h9')],
    })
    expect(decision.nextAllowedTools).toEqual(['list_agents'])
  })

  it('drops an orphaned commit tool whose preview counterpart was removed by drift', () => {
    const decision = computeDaptaDrift({
      allowedTools: ['preview_update_voice_agent', 'commit_update_voice_agent'],
      storedTools: [
        { name: 'preview_update_voice_agent', inputSchemaHash: 'h1', policy: 'preview' },
        { name: 'commit_update_voice_agent', inputSchemaHash: 'h2', policy: 'commit' },
      ],
      // preview_update_voice_agent's schema changed (excluded); commit's did not.
      liveTools: [tool('preview_update_voice_agent', 'h1-changed', 'preview'), tool('commit_update_voice_agent', 'h2', 'commit')],
    })
    expect(decision.schemaChangedSelectedTools).toEqual(['preview_update_voice_agent'])
    expect(decision.nextAllowedTools, 'commit_update_voice_agent must not survive alone without its preview').toEqual([])
  })

  it('keeps a commit tool whose preview counterpart also survives drift', () => {
    const decision = computeDaptaDrift({
      allowedTools: ['preview_update_voice_agent', 'commit_update_voice_agent'],
      storedTools: [
        { name: 'preview_update_voice_agent', inputSchemaHash: 'h1', policy: 'preview' },
        { name: 'commit_update_voice_agent', inputSchemaHash: 'h2', policy: 'commit' },
      ],
      liveTools: [tool('preview_update_voice_agent', 'h1', 'preview'), tool('commit_update_voice_agent', 'h2', 'commit')],
    })
    expect(decision.changed).toBe(false)
    expect(decision.nextAllowedTools).toEqual(['preview_update_voice_agent', 'commit_update_voice_agent'])
  })

  it('computes a fingerprint deterministic in tool order', () => {
    const a = computeDaptaDrift({ allowedTools: [], storedTools: [], liveTools: [tool('a', 'h1'), tool('b', 'h2')] })
    const b = computeDaptaDrift({ allowedTools: [], storedTools: [], liveTools: [tool('b', 'h2'), tool('a', 'h1')] })
    expect(a.fingerprint).toBe(b.fingerprint)
  })

  it('an empty allowed_tools selection is trivially unchanged regardless of live drift', () => {
    const decision = computeDaptaDrift({
      allowedTools: [],
      storedTools: [{ name: 'list_agents', inputSchemaHash: 'h1', policy: 'safe_read' }],
      liveTools: [tool('list_agents', 'h2')],
    })
    expect(decision.changed).toBe(false)
    expect(decision.nextAllowedTools).toEqual([])
  })
})
