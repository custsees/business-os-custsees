import { describe, expect, it } from 'vitest'
import { buildMockUsage, buildMockMcpRuns, buildMockOverview } from './mock'

/**
 * These two builders exist because `useDeckUsage` and `useDeckMcpRuns` had no
 * demo branch at all — with demo mode on, the Deck's Consumo view rendered the
 * installation's real spend and real remote-MCP call history. The tests below
 * guard the two properties that make a demo payload trustworthy: its own
 * totals add up, and it agrees with the rest of the demo Deck.
 */

describe('buildMockUsage', () => {
  it('totals are the sum of the per-model breakdown, not an independent number', () => {
    const usage = buildMockUsage(7)
    expect(usage.totals.runs).toBe(usage.byModel.reduce((a, m) => a + m.runs, 0))
    expect(usage.totals.costUsdEquivalent).toBeCloseTo(
      usage.byModel.reduce((a, m) => a + m.costUsdEquivalent, 0),
      6,
    )
    expect(usage.totals.totalInputTokens).toBe(usage.byModel.reduce((a, m) => a + m.totalInputTokens, 0))
    expect(usage.totals.outputTokens).toBe(usage.byModel.reduce((a, m) => a + m.outputTokens, 0))
  })

  it('is deterministic — the same window always renders the same numbers', () => {
    expect(buildMockUsage(7)).toEqual(buildMockUsage(7))
  })

  it('scales with the window, so switching 7d/30d/90d visibly changes something', () => {
    expect(buildMockUsage(30).totals.runs).toBeGreaterThan(buildMockUsage(7).totals.runs)
    expect(buildMockUsage(90).totals.costUsdEquivalent).toBeGreaterThan(buildMockUsage(30).totals.costUsdEquivalent)
  })

  it('reports the window it was asked for', () => {
    const usage = buildMockUsage(30)
    expect(usage.window.days).toBe(30)
    expect(new Date(usage.window.to).getTime()).toBeGreaterThan(new Date(usage.window.from).getTime())
  })

  it('declares no quota rather than inventing a subscription', () => {
    // Rate-limit windows come from probing a live daemon, which demo mode does
    // not have. `available: false` is the honest shape the UI already renders
    // as "no quota data" — never as "quota at 0".
    const usage = buildMockUsage(7)
    expect(usage.limits?.available).toBe(false)
    expect(usage.limits?.reason).toBe('no-subscription')
    expect(usage.limits?.rateLimits).toEqual([])
  })

  it('never reports coverage it does not have — runsWithUsage cannot exceed runs', () => {
    for (const days of [7, 30, 90]) {
      const usage = buildMockUsage(days)
      expect(usage.coverage.runsWithUsage).toBeLessThanOrEqual(usage.totals.runs)
      expect(usage.coverage.runsWithUsage).toBeGreaterThan(0)
    }
  })
})

describe('buildMockMcpRuns', () => {
  it('totalCalls is the sum of the per-tool breakdown', () => {
    const runs = buildMockMcpRuns(7)
    expect(runs.totalCalls).toBe(runs.byTool.reduce((a, t) => a + t.count, 0))
  })

  it('status counts add up to the total', () => {
    const runs = buildMockMcpRuns(7)
    expect(runs.byStatus.reduce((a, s) => a + s.count, 0)).toBe(runs.totalCalls)
  })

  it('agrees with the demo overview it sits next to — same connection ids', () => {
    // A demo whose Consumo view cites connections the demo Map has never
    // heard of is worse than no demo at all.
    const overviewConnectionIds = new Set(
      (buildMockOverview('en').inventory?.mcpConnections ?? []).map((c) => c.id),
    )
    for (const conn of buildMockMcpRuns(7).connections) {
      expect(overviewConnectionIds.has(conn.id)).toBe(true)
    }
    for (const row of buildMockMcpRuns(7).byConnection) {
      expect(row.connectionId === null || overviewConnectionIds.has(row.connectionId)).toBe(true)
    }
  })

  it('agrees with the demo overview on agent ids too', () => {
    const agentIds = new Set((buildMockOverview('en').inventory?.agents ?? []).map((a) => a.id))
    for (const row of buildMockMcpRuns(7).byAgent) {
      expect(row.agentId === null || agentIds.has(row.agentId)).toBe(true)
    }
  })

  it('is deterministic', () => {
    expect(buildMockMcpRuns(7)).toEqual(buildMockMcpRuns(7))
  })
})
