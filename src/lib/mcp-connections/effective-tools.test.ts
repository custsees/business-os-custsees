import { describe, expect, it } from 'vitest'
import { effectiveToolsForAgent, inertToolsForAgent } from './effective-tools'
import type { ToolPolicy } from './types'

const POLICIES: Record<string, ToolPolicy> = {
  LIST_AGENTS: 'safe_read',
  GET_CALL_DETAIL: 'sensitive_read',
  CREATE_AGENT: 'commit',
  DELETE_WORKSPACE: 'restricted',
}
const ALLOWED = ['LIST_AGENTS', 'GET_CALL_DETAIL', 'CREATE_AGENT', 'DELETE_WORKSPACE']

describe('effectiveToolsForAgent', () => {
  it('returns every non-restricted workspace tool when the agent has no grant entry (undefined ⇒ all)', () => {
    expect(effectiveToolsForAgent(ALLOWED, POLICIES, undefined)).toEqual(['LIST_AGENTS', 'GET_CALL_DETAIL', 'CREATE_AGENT'])
  })

  it('returns nothing for an explicit empty grant, distinct from undefined', () => {
    expect(effectiveToolsForAgent(ALLOWED, POLICIES, [])).toEqual([])
  })

  it('intersects a narrowing grant with the workspace ceiling', () => {
    expect(effectiveToolsForAgent(ALLOWED, POLICIES, ['LIST_AGENTS'])).toEqual(['LIST_AGENTS'])
  })

  it('drops a grant naming a tool the workspace no longer enables', () => {
    expect(effectiveToolsForAgent(ALLOWED, POLICIES, ['LIST_AGENTS', 'SOME_REMOVED_TOOL'])).toEqual(['LIST_AGENTS'])
  })

  it('never returns a restricted tool even if somehow named in the grant', () => {
    expect(effectiveToolsForAgent(ALLOWED, POLICIES, ['DELETE_WORKSPACE'])).toEqual([])
  })

  it('never returns a restricted tool for an undefined (all) grant either', () => {
    expect(effectiveToolsForAgent(ALLOWED, POLICIES, undefined)).not.toContain('DELETE_WORKSPACE')
  })
})

describe('inertToolsForAgent', () => {
  it('is empty when the agent has no grant entry', () => {
    expect(inertToolsForAgent(ALLOWED, POLICIES, undefined)).toEqual([])
  })

  it('is empty when every granted tool is still enabled workspace-wide', () => {
    expect(inertToolsForAgent(ALLOWED, POLICIES, ['LIST_AGENTS'])).toEqual([])
  })

  it('lists a granted tool the workspace no longer enables', () => {
    expect(inertToolsForAgent(ALLOWED, POLICIES, ['LIST_AGENTS', 'SOME_REMOVED_TOOL'])).toEqual(['SOME_REMOVED_TOOL'])
  })

  it('lists a granted tool that has since become restricted', () => {
    expect(inertToolsForAgent(ALLOWED, POLICIES, ['DELETE_WORKSPACE'])).toEqual(['DELETE_WORKSPACE'])
  })
})
