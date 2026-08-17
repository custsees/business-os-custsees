import { describe, expect, it } from 'vitest'
import fixture from './__fixtures__/tool-discovery-2026-08-13.json'
import { DAPTA_TOOL_POLICY, daptaPreviewCommitPairs, getDaptaToolPolicy } from './policy'

const fixtureNames = fixture.tools.map((tool) => tool.name)

describe('DAPTA_TOOL_POLICY completeness against the 2026-08-13 fixture', () => {
  it('has exactly one entry for every fixture tool — no missing, no stale', () => {
    const manifestNames = Object.keys(DAPTA_TOOL_POLICY)
    expect(new Set(manifestNames)).toEqual(new Set(fixtureNames))
    expect(manifestNames.length).toBe(fixtureNames.length)
  })

  it('assigns only known policy values', () => {
    const known = new Set(['safe_read', 'sensitive_read', 'preview', 'commit', 'direct_effect', 'restricted'])
    for (const [tool, policy] of Object.entries(DAPTA_TOOL_POLICY)) {
      expect(known.has(policy), `${tool} has unknown policy ${policy}`).toBe(true)
    }
  })

  it('defaults an unknown tool name to restricted', () => {
    expect(getDaptaToolPolicy('some_tool_the_server_adds_tomorrow')).toBe('restricted')
  })
})

describe('required invariants (PRP 03)', () => {
  it('classifies exactly the seven preview_* tools as preview', () => {
    const previews = Object.entries(DAPTA_TOOL_POLICY).filter(([name]) => name.startsWith('preview_'))
    expect(previews).toHaveLength(7)
    for (const [, policy] of previews) expect(policy).toBe('preview')
  })

  it('classifies exactly the seven matching commit_* tools as commit', () => {
    const commits = Object.entries(DAPTA_TOOL_POLICY).filter(([name]) => name.startsWith('commit_'))
    expect(commits).toHaveLength(7)
    for (const [, policy] of commits) expect(policy).toBe('commit')
  })

  it('every preview_* has a matching commit_* and vice versa', () => {
    const pairs = daptaPreviewCommitPairs()
    expect(pairs).toHaveLength(7)
    const previewNames = Object.keys(DAPTA_TOOL_POLICY).filter((n) => n.startsWith('preview_'))
    const commitNames = Object.keys(DAPTA_TOOL_POLICY).filter((n) => n.startsWith('commit_'))
    for (const name of previewNames) expect(commitNames).toContain(`commit_${name.slice('preview_'.length)}`)
    for (const name of commitNames) expect(previewNames).toContain(`preview_${name.slice('commit_'.length)}`)
  })

  it('create_voice_agent is direct_effect', () => {
    expect(DAPTA_TOOL_POLICY.create_voice_agent).toBe('direct_effect')
  })

  it('get_flow_webhook_url is restricted', () => {
    expect(DAPTA_TOOL_POLICY.get_flow_webhook_url).toBe('restricted')
  })

  it('exactly one tool is direct_effect and exactly one is restricted', () => {
    const byPolicy = (policy: string) => Object.values(DAPTA_TOOL_POLICY).filter((p) => p === policy).length
    expect(byPolicy('direct_effect')).toBe(1)
    expect(byPolicy('restricted')).toBe(1)
  })

  it('record-level / sensitive groups are at least sensitive_read', () => {
    const mustBeSensitiveOrHigher = [
      'aggregate_variable_results', 'analyze_variable_usage', 'discover_variables_from_calls',
      'find_qualified_leads', 'list_call_examples_by_category', 'list_calls', 'list_negative_feedback',
      'search_calls_by_phone', 'list_calls_with_audio', 'get_text_agent_conversations',
      'get_workspace_whatsapp_lines', 'get_flow_details', 'get_workspace_integrations',
      'get_current_workspace_meetings', 'get_organization_meetings', 'get_organization_calendars',
      'get_scheduled_bots', 'get_meeting_by_bot_id', 'get_meeting_statistics', 'search_meetings_by_title',
      'get_my_balance', 'get_my_usage', 'get_my_subscription',
    ]
    const atLeastSensitive = new Set(['sensitive_read', 'preview', 'commit', 'direct_effect', 'restricted'])
    for (const tool of mustBeSensitiveOrHigher) {
      expect(atLeastSensitive.has(DAPTA_TOOL_POLICY[tool]), `${tool} should be at least sensitive_read`).toBe(true)
    }
  })

  it('every fixture tool is covered — no silent restricted-by-omission drift', () => {
    for (const name of fixtureNames) {
      expect(DAPTA_TOOL_POLICY[name], `${name} missing from manifest`).toBeDefined()
    }
  })
})
