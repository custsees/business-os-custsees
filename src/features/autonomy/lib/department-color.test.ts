import { describe, it, expect } from 'vitest'
import { buildCatalog } from '../data'

// PRP 28 Part 2 — regression guard for the department-color lane ramp. The
// Human-led lane's dark tier mixes the ACTIVE department's color toward
// black (globals.css's --autonomy-tier-dark + LaneRow's card/hover/active
// overrides); a future 9th department or a recolor of an existing one could
// silently pick a color light enough to fail contrast against the ink token
// (#fafafa) the way a hand-picked hex nearly did in Part 1. Reads
// catalog.getDepartments(), not a hardcoded color list, so it can't go
// stale the way a hand-copied hex table would.

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

/** Mirrors `color-mix(in srgb, deptColor <pct>%, black)` — straight
 * gamma-encoded channel interpolation, no linearization (that's what "in
 * srgb" means in the CSS spec, as opposed to "in srgb-linear"). */
function mixTowardBlack(deptHex: string, pct: number): [number, number, number] {
  const [r, g, b] = hexToRgb(deptHex)
  const p = pct / 100
  return [r * p, g * p, b * p]
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs
}

function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  const lighter = Math.max(la, lb)
  const darker = Math.min(la, lb)
  return (lighter + 0.05) / (darker + 0.05)
}

const INK: [number, number, number] = hexToRgb('#fafafa')

// Mix percentages from globals.css / LaneRow.tsx's laneOverride (dept % toward black).
const LAYERS = {
  row: 45,
  card: 32,
  hover: 26,
  active: 36,
}

describe.each([['business'], ['family']] as const)(
  'autonomy board dark-tier ramp (%s) — contrast against every real department color',
  (mode) => {
    const catalog = buildCatalog(mode)
    const departments = catalog.getDepartments('en')

    it('has at least one department to verify against', () => {
      expect(departments.length).toBeGreaterThan(0)
    })

    for (const dept of departments) {
      for (const [layer, pct] of Object.entries(LAYERS)) {
        it(`${dept.id} — ${layer} background (${pct}% dept / ${100 - pct}% black) clears WCAG AA (4.5:1) against #fafafa`, () => {
          const bg = mixTowardBlack(dept.color, pct)
          const ratio = contrastRatio(INK, bg)
          expect(ratio).toBeGreaterThanOrEqual(4.5)
        })
      }
    }
  },
)
