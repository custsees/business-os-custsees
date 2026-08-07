import type { TourStep } from '../types/tour'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

type Side = TourStep['placement']

const GAP = 12
const MARGIN = 8
const OPPOSITE: Record<'top' | 'bottom' | 'left' | 'right', 'top' | 'bottom' | 'left' | 'right'> = {
  top: 'bottom',
  bottom: 'top',
  left: 'right',
  right: 'left',
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

function fits(side: 'top' | 'bottom' | 'left' | 'right', anchor: Rect, card: { width: number; height: number }, viewport: { width: number; height: number }): boolean {
  switch (side) {
    case 'top': return anchor.y - GAP - card.height >= 0
    case 'bottom': return anchor.y + anchor.height + GAP + card.height <= viewport.height
    case 'left': return anchor.x - GAP - card.width >= 0
    case 'right': return anchor.x + anchor.width + GAP + card.width <= viewport.width
  }
}

/** Preferred side, flipped if it overflows, then shifted along the cross
 * axis to stay in-viewport without ever detaching from the anchor. No
 * `@floating-ui/react` — ~80 lines is cheaper than the dependency (epic
 * README's "Deliberately out of scope"; reversible if this fights back). */
export function placeCoachMark(
  anchor: Rect,
  card: { width: number; height: number },
  viewport: { width: number; height: number },
  preferred: Side,
): { x: number; y: number; side: Side; arrowOffset: number } {
  if (preferred === 'center') {
    const x = clamp((viewport.width - card.width) / 2, MARGIN, viewport.width - card.width - MARGIN)
    const y = clamp((viewport.height - card.height) / 2, MARGIN, viewport.height - card.height - MARGIN)
    return { x, y, side: 'center', arrowOffset: card.width / 2 }
  }

  let side = preferred
  if (!fits(side, anchor, card, viewport) && fits(OPPOSITE[side], anchor, card, viewport)) {
    side = OPPOSITE[side]
  }

  let x: number
  let y: number

  if (side === 'top' || side === 'bottom') {
    x = anchor.x + anchor.width / 2 - card.width / 2
    y = side === 'top' ? anchor.y - GAP - card.height : anchor.y + anchor.height + GAP
  } else {
    y = anchor.y + anchor.height / 2 - card.height / 2
    x = side === 'left' ? anchor.x - GAP - card.width : anchor.x + anchor.width + GAP
  }

  const clampedX = clamp(x, MARGIN, viewport.width - card.width - MARGIN)
  const clampedY = clamp(y, MARGIN, viewport.height - card.height - MARGIN)

  const arrowOffset =
    side === 'top' || side === 'bottom'
      ? clamp(anchor.x + anchor.width / 2 - clampedX, 12, Math.max(12, card.width - 12))
      : clamp(anchor.y + anchor.height / 2 - clampedY, 12, Math.max(12, card.height - 12))

  return { x: clampedX, y: clampedY, side, arrowOffset }
}
