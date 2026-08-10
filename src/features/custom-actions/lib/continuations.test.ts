import { describe, expect, it } from 'vitest'
import { actionOriginHref, buildActionContinuationDraft } from './continuations'

describe('Connected Action continuations', () => {
  it('creates an editable, context-preserving chat draft without protected execution data', () => {
    const draft = buildActionContinuationDraft({ actionName: 'Send leadership update', provider: 'slack', agentId: 'operator', originJobId: 'weekly-summary' })
    expect(draft).toContain('Send leadership update')
    expect(draft).toContain('weekly-summary')
    expect(draft).not.toMatch(/hooks\.slack|https?:|\{\{|payload|template/i)
  })

  it('returns only a local Autonomy destination when origin context exists', () => {
    expect(actionOriginHref('weekly summary')).toBe('/autonomia?view=board&job=weekly%20summary')
    expect(actionOriginHref(null)).toBeNull()
  })
})
