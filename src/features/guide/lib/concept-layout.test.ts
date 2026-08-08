import { describe, it, expect } from 'vitest'
import { CONCEPT_NODES } from '../data/concepts'
import { layoutConcepts, edgePath, contentSize, type PositionedNode } from './concept-layout'

const DESKTOP = { width: 960, height: 420 }
const NARROW = { width: 320, height: 640 }

describe('layoutConcepts', () => {
  it('gives every node a finite position', () => {
    const positioned = layoutConcepts(CONCEPT_NODES, DESKTOP)
    expect(positioned).toHaveLength(CONCEPT_NODES.length)
    for (const p of positioned) {
      expect(Number.isFinite(p.x)).toBe(true)
      expect(Number.isFinite(p.y)).toBe(true)
    }
  })

  it('never places two nodes on top of each other', () => {
    const positioned = layoutConcepts(CONCEPT_NODES, DESKTOP)
    const seen = new Set<string>()
    for (const p of positioned) {
      const key = `${p.x},${p.y}`
      expect(seen.has(key)).toBe(false)
      seen.add(key)
    }
  })

  it('is stable across calls with the same input', () => {
    const a = layoutConcepts(CONCEPT_NODES, DESKTOP)
    const b = layoutConcepts(CONCEPT_NODES, DESKTOP)
    expect(a).toEqual(b)
  })

  it('yields in-bounds, finite coordinates on a narrow viewport', () => {
    const positioned = layoutConcepts(CONCEPT_NODES, NARROW)
    const { width, height } = contentSize(CONCEPT_NODES, NARROW)
    for (const p of positioned) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.y).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(width)
      expect(p.y).toBeLessThanOrEqual(height)
    }
  })
})

describe('edgePath', () => {
  const from: PositionedNode = { id: 'agent', x: 100, y: 100 }
  const to: PositionedNode = { id: 'blueprint', x: 300, y: 100 }

  it('draws a declares back-edge distinct from a flow edge on the same pair', () => {
    expect(edgePath(from, to, 'declares')).not.toBe(edgePath(from, to, 'flow'))
  })

  it('always produces valid path commands', () => {
    const path = edgePath(from, to, 'flow')
    expect(path.startsWith('M ')).toBe(true)
    expect(path.length).toBeGreaterThan(10)
  })
})
