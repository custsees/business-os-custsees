import { describe, expect, it } from 'vitest'
import { aggregateToolUsage } from './tool-usage'

describe('aggregateToolUsage', () => {
  it('counts invocations per tool and takes lastUsedAt from the first (newest) row', () => {
    const usage = aggregateToolUsage([
      { tool_name: 'get_call_analytics', created_at: '2026-08-14T10:00:00Z' },
      { tool_name: 'get_call_analytics', created_at: '2026-08-13T10:00:00Z' },
      { tool_name: 'list_agents', created_at: '2026-08-12T10:00:00Z' },
    ])
    expect(usage.get('get_call_analytics')).toEqual({ count: 2, lastUsedAt: '2026-08-14T10:00:00Z' })
    expect(usage.get('list_agents')).toEqual({ count: 1, lastUsedAt: '2026-08-12T10:00:00Z' })
  })

  it('returns an empty map for no rows', () => {
    expect(aggregateToolUsage([]).size).toBe(0)
  })

  it('an oldest-first input silently produces the wrong lastUsedAt — callers must sort desc', () => {
    const usage = aggregateToolUsage([
      { tool_name: 'get_call_analytics', created_at: '2026-08-13T10:00:00Z' },
      { tool_name: 'get_call_analytics', created_at: '2026-08-14T10:00:00Z' },
    ])
    // Documents the ordering contract rather than asserting a "fix" — the
    // function trusts its input's order, same as its own header says.
    expect(usage.get('get_call_analytics')?.lastUsedAt).toBe('2026-08-13T10:00:00Z')
  })
})
