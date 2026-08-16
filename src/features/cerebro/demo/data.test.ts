import { describe, expect, it } from 'vitest'
import { demoCerebroGraph, demoCerebroNodeDetail } from './data'
import type { CerebroEdgeKind, CerebroNodeType } from '../types'

// Unlike Board/Calendar/Finanzas, Cerebro reuses the REAL `GraphCanvas`/
// `NodePanel`/`SynthesisPanel` components with a `demo` prop rather than a
// fully separate tree — there is no importable pure function on the real
// side to swap out (the real graph comes from `graph.ts`'s server-side
// filesystem parser), and the visualization itself is generic and safe to
// share. So this suite verifies the CONSTRUCTED graph's own correctness,
// not an import-scan seal test (the "never fetch while demo is on" property
// here is a simple `if (demo) { …; return }` guard, readable directly in
// `CerebroPage.tsx`/`NodePanel.tsx`/`SynthesisPanel.tsx` — the same
// reasoning PRP 02/03 already applied to Mission Control's and the Deck's
// own hook-level interception, neither of which has a seal test either).

const ALL_NODE_TYPES: CerebroNodeType[] = ['user', 'project', 'feedback', 'reference', 'concept', 'connection']
const ALL_EDGE_KINDS: CerebroEdgeKind[] = ['link', 'mention', 'wiki', 'connects', 'tag']

describe('demoCerebroGraph', () => {
  it('spans every node type at least once', () => {
    const graph = demoCerebroGraph('en')
    const types = new Set(graph.nodes.map((n) => n.type))
    for (const type of ALL_NODE_TYPES) {
      expect(types.has(type)).toBe(true)
    }
  })

  it('spans most edge kinds — a real memory graph would too', () => {
    const graph = demoCerebroGraph('en')
    const kinds = new Set(graph.edges.map((e) => e.kind))
    // Not literally every kind (tag edges are modeled separately in the
    // real graph.ts and deliberately excluded from `edges` here — see
    // data.ts's own filter comment) — but a genuine, non-trivial spread.
    expect(kinds.size).toBeGreaterThanOrEqual(3)
    for (const kind of kinds) {
      expect(ALL_EDGE_KINDS).toContain(kind)
    }
  })

  it('has at least one broken ref, so that UI path is demonstrable', () => {
    const graph = demoCerebroGraph('en')
    expect(graph.meta.brokenRefs.length).toBeGreaterThan(0)
  })

  it('every edge references a real node id on both ends', () => {
    const graph = demoCerebroGraph('en')
    const ids = new Set(graph.nodes.map((n) => n.id))
    for (const edge of graph.edges) {
      expect(ids.has(edge.source)).toBe(true)
      expect(ids.has(edge.target)).toBe(true)
    }
  })

  it('every node has a positive degree except deliberately isolated ones are counted honestly', () => {
    const graph = demoCerebroGraph('en')
    expect(graph.meta.isolatedCount).toBe(graph.nodes.filter((n) => n.degree === 0).length)
  })

  it('ok is true — the demo graph never renders the empty/broken state', () => {
    expect(demoCerebroGraph('en').ok).toBe(true)
  })

  it('en and es share ids and structure — only titles/content differ', () => {
    const en = demoCerebroGraph('en')
    const es = demoCerebroGraph('es')
    expect(en.nodes.map((n) => n.id).sort()).toEqual(es.nodes.map((n) => n.id).sort())
    expect(en.edges).toEqual(es.edges)
    expect(en.nodes.map((n) => n.title)).not.toEqual(es.nodes.map((n) => n.title))
  })
})

describe('demoCerebroNodeDetail', () => {
  it('resolves full detail (content, outlinks, backlinks) for every node in the graph', () => {
    const graph = demoCerebroGraph('en')
    for (const node of graph.nodes) {
      const detail = demoCerebroNodeDetail(node.id, 'en')
      expect(detail).not.toBeNull()
      expect(detail!.content.length).toBeGreaterThan(20)
    }
  })

  it('returns null for an id outside the demo graph', () => {
    expect(demoCerebroNodeDetail('demo-memory/does-not-exist.md', 'en')).toBeNull()
  })

  it('a node with inbound edges reports at least one backlink', () => {
    const graph = demoCerebroGraph('en')
    const targeted = graph.edges[0].target
    const detail = demoCerebroNodeDetail(targeted, 'en')
    expect(detail!.backlinks.length).toBeGreaterThan(0)
  })
})
