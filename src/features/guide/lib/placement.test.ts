import { describe, it, expect } from 'vitest'
import { placeCoachMark, type Rect } from './placement'

const VIEWPORT = { width: 1024, height: 768 }
const CARD = { width: 240, height: 120 }

describe('placeCoachMark', () => {
  it('honors the preferred side when it fits', () => {
    const anchor: Rect = { x: 400, y: 300, width: 100, height: 40 }
    const result = placeCoachMark(anchor, CARD, VIEWPORT, 'bottom')
    expect(result.side).toBe('bottom')
    expect(result.y).toBeGreaterThan(anchor.y)
  })

  it('flips bottom to top when bottom overflows the viewport', () => {
    const anchor: Rect = { x: 400, y: 700, width: 100, height: 40 }
    const result = placeCoachMark(anchor, CARD, VIEWPORT, 'bottom')
    expect(result.side).toBe('top')
    expect(result.y).toBeLessThan(anchor.y)
  })

  it('flips right to left when right overflows the viewport', () => {
    const anchor: Rect = { x: 900, y: 300, width: 80, height: 40 }
    const result = placeCoachMark(anchor, CARD, VIEWPORT, 'right')
    expect(result.side).toBe('left')
    expect(result.x).toBeLessThan(anchor.x)
  })

  it('shifts along the cross axis to stay in-viewport without detaching from the anchor', () => {
    const anchor: Rect = { x: 5, y: 300, width: 40, height: 40 }
    const result = placeCoachMark(anchor, CARD, VIEWPORT, 'bottom')
    // Centered-on-anchor x would be negative (5 + 20 - 120); it must have
    // been shifted to stay on-screen, not just clamped to the anchor.
    expect(result.x).toBeGreaterThanOrEqual(0)
    expect(result.x).toBeLessThan(anchor.x + anchor.width / 2)
  })

  it('keeps arrowOffset within the card after shifting', () => {
    const anchor: Rect = { x: 5, y: 300, width: 40, height: 40 }
    const result = placeCoachMark(anchor, CARD, VIEWPORT, 'bottom')
    expect(result.arrowOffset).toBeGreaterThanOrEqual(0)
    expect(result.arrowOffset).toBeLessThanOrEqual(CARD.width)
  })

  it('ignores the anchor entirely when placement is center', () => {
    const anchor: Rect = { x: 999, y: 999, width: 10, height: 10 }
    const result = placeCoachMark(anchor, CARD, VIEWPORT, 'center')
    expect(result.side).toBe('center')
    expect(result.x).toBeCloseTo((VIEWPORT.width - CARD.width) / 2, 0)
    expect(result.y).toBeCloseTo((VIEWPORT.height - CARD.height) / 2, 0)
  })

  it('returns in-bounds coordinates even for a card larger than the viewport', () => {
    const anchor: Rect = { x: 100, y: 100, width: 40, height: 40 }
    const hugeCard = { width: 2000, height: 2000 }
    const result = placeCoachMark(anchor, hugeCard, VIEWPORT, 'center')
    expect(result.x).toBeGreaterThanOrEqual(0)
    expect(result.y).toBeGreaterThanOrEqual(0)
    expect(Number.isFinite(result.x)).toBe(true)
    expect(Number.isFinite(result.y)).toBe(true)
  })
})
