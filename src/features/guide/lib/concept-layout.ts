import type { ConceptEdgeDef, ConceptId, ConceptNodeDef } from '../data/concepts'

export interface PositionedNode {
  id: ConceptId
  x: number
  y: number
}

export const NODE_WIDTH = 150
export const NODE_HEIGHT = 54
export const NODE_HALF_WIDTH = NODE_WIDTH / 2
export const NODE_HALF_HEIGHT = NODE_HEIGHT / 2

const PADDING = 64
const ROW_HEIGHT = 150
const BASE_COLUMN_WIDTH = 240
// Below this the diagram tightens spacing rather than letting content
// balloon further past what the wrapper's own horizontal scroll already
// has to cover (the page body itself must never scroll sideways).
const NARROW_VIEWPORT_WIDTH = 640
const NARROW_COLUMN_WIDTH = 160

function columnWidthFor(viewport: { width: number; height: number }): number {
  return viewport.width < NARROW_VIEWPORT_WIDTH ? NARROW_COLUMN_WIDTH : BASE_COLUMN_WIDTH
}

/** Pure grid placement: (column, row) → pixel coordinates. No randomness,
 * so the same input always produces the same output. */
export function layoutConcepts(
  nodes: readonly ConceptNodeDef[],
  viewport: { width: number; height: number },
): PositionedNode[] {
  const columnWidth = columnWidthFor(viewport)
  return nodes.map((node) => ({
    id: node.id,
    x: PADDING + node.column * columnWidth,
    y: PADDING + node.row * ROW_HEIGHT,
  }))
}

/** The SVG content area the layout actually needs — independent of the
 * physical viewport, which only tightens column spacing (see above). */
export function contentSize(
  nodes: readonly ConceptNodeDef[],
  viewport: { width: number; height: number },
): { width: number; height: number } {
  const columnWidth = columnWidthFor(viewport)
  const maxColumn = nodes.reduce((m, n) => Math.max(m, n.column), 0)
  const maxRow = nodes.reduce((m, n) => Math.max(m, n.row), 0)
  return {
    width: PADDING * 2 + maxColumn * columnWidth + 80,
    height: PADDING * 2 + maxRow * ROW_HEIGHT + 20,
  }
}

/** Computes clean connecting SVG path from node boundary to node boundary. */
export function edgePath(from: PositionedNode, to: PositionedNode, kind: ConceptEdgeDef['kind']): string {
  if (kind === 'declares') {
    // Agent (row 1) -> Blueprint (row 0) right-side loop
    const startX = from.x + NODE_HALF_WIDTH
    const startY = from.y
    const endX = to.x + NODE_HALF_WIDTH + 4
    const endY = to.y
    const curveX = Math.max(startX, endX) + 64
    return `M ${startX} ${startY} C ${curveX} ${startY}, ${curveX} ${endY}, ${endX} ${endY}`
  }

  if (from.y === to.y) {
    // Horizontal flow line between nodes on the same row
    const startX = from.x < to.x ? from.x + NODE_HALF_WIDTH : from.x - NODE_HALF_WIDTH
    const endX = from.x < to.x ? to.x - NODE_HALF_WIDTH - 4 : to.x + NODE_HALF_WIDTH + 4
    return `M ${startX} ${from.y} L ${endX} ${to.y}`
  }

  if (from.x === to.x) {
    // Vertical flow line between nodes in the same column
    const startY = from.y < to.y ? from.y + NODE_HALF_HEIGHT : from.y - NODE_HALF_HEIGHT
    const endY = from.y < to.y ? to.y - NODE_HALF_HEIGHT - 4 : to.y + NODE_HALF_HEIGHT + 4
    return `M ${from.x} ${startY} L ${to.x} ${endY}`
  }

  const startX = from.x < to.x ? from.x + NODE_HALF_WIDTH : from.x - NODE_HALF_WIDTH
  const endX = from.x < to.x ? to.x - NODE_HALF_WIDTH - 4 : to.x + NODE_HALF_WIDTH + 4
  const midX = (startX + endX) / 2
  return `M ${startX} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${endX} ${to.y}`
}

/** Computes the midpoint coordinate along an edge curve for placing relationship badges cleanly without collision. */
export function edgeLabelPosition(
  from: PositionedNode,
  to: PositionedNode,
  kind: ConceptEdgeDef['kind'],
): { x: number; y: number } {
  if (kind === 'declares') {
    const curveX = Math.max(from.x, to.x) + NODE_HALF_WIDTH + 64
    return {
      x: curveX - 8,
      y: (from.y + to.y) / 2,
    }
  }

  if (from.y === to.y) {
    const startX = from.x < to.x ? from.x + NODE_HALF_WIDTH : from.x - NODE_HALF_WIDTH
    const endX = from.x < to.x ? to.x - NODE_HALF_WIDTH : to.x + NODE_HALF_WIDTH
    return {
      x: (startX + endX) / 2,
      y: from.y - 14,
    }
  }

  if (from.x === to.x) {
    const startY = from.y < to.y ? from.y + NODE_HALF_HEIGHT : from.y - NODE_HALF_HEIGHT
    const endY = from.y < to.y ? to.y - NODE_HALF_HEIGHT : to.y + NODE_HALF_HEIGHT
    return {
      x: from.x,
      y: (startY + endY) / 2,
    }
  }

  return {
    x: (from.x + to.x) / 2,
    y: (from.y + to.y) / 2 - 12,
  }
}
