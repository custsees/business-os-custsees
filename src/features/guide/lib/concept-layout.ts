import type { ConceptEdgeDef, ConceptId, ConceptNodeDef } from '../data/concepts'

export interface PositionedNode {
  id: ConceptId
  x: number
  y: number
}

const PADDING = 56
const ROW_HEIGHT = 140
const BASE_COLUMN_WIDTH = 220
// Below this the diagram tightens spacing rather than letting content
// balloon further past what the wrapper's own horizontal scroll already
// has to cover (the page body itself must never scroll sideways).
const NARROW_VIEWPORT_WIDTH = 640
const NARROW_COLUMN_WIDTH = 150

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
    width: PADDING * 2 + maxColumn * columnWidth,
    height: PADDING * 2 + maxRow * ROW_HEIGHT,
  }
}

/** A `declares` edge (the Agent→Blueprint back-reference) is drawn as a
 * curve that dips below both endpoints, so it reads visually distinct from
 * a `flow` edge even between the same pair of nodes — getting these
 * confused would teach the taxonomy incorrectly. */
export function edgePath(from: PositionedNode, to: PositionedNode, kind: ConceptEdgeDef['kind']): string {
  if (kind === 'declares') {
    const dipY = Math.max(from.y, to.y) + 46
    return `M ${from.x} ${from.y} C ${from.x} ${dipY}, ${to.x} ${dipY}, ${to.x} ${to.y}`
  }
  const midX = (from.x + to.x) / 2
  return `M ${from.x} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x} ${to.y}`
}
