'use client'

import type { Rect } from '../../lib/placement'

interface SpotlightProps {
  rect: Rect | null
  reducedMotion: boolean
}

const PAD = 8
const RADIUS = 12

/** SVG-mask cutout — not four positioned divs (seams at the corners, no
 * radius) and not `box-shadow: 0 0 0 9999px` (no blur, poor radius
 * control). `pointer-events: none` throughout, so every click reaches the
 * real page underneath: decision 4 (hybrid advance) means the tour never
 * needs to trap clicks.
 *
 * z-[200]: the ceiling anywhere else in this app is z-[110] (JobDrawer,
 * ToastProvider) and Modal.tsx is z-[100] — the tour must be able to
 * spotlight elements inside JobDrawer, so it claims a value above both
 * rather than reusing either. */
export function Spotlight({ rect, reducedMotion }: SpotlightProps) {
  // An anchor that never resolved falls back to the unanchored coach mark
  // (useAnchorRect already warned once in dev) — never render a dark
  // overlay with no cutout in it.
  if (!rect) return null

  const x = rect.x - PAD
  const y = rect.y - PAD
  const width = rect.width + PAD * 2
  const height = rect.height + PAD * 2

  return (
    <svg className="fixed inset-0 z-[200] pointer-events-none" width="100%" height="100%" aria-hidden="true">
      <defs>
        <mask id="tour-cutout">
          <rect width="100%" height="100%" fill="white" />
          <rect
            x={x}
            y={y}
            width={width}
            height={height}
            rx={RADIUS}
            fill="black"
            style={{
              transitionProperty: reducedMotion ? 'none' : 'x, y, width, height',
              transitionDuration: reducedMotion ? '0s' : 'var(--duration-normal)',
              transitionTimingFunction: 'var(--ease-out-expo)',
            }}
          />
        </mask>
      </defs>
      <rect width="100%" height="100%" fill="rgb(0 0 0 / 0.62)" mask="url(#tour-cutout)" />
    </svg>
  )
}
