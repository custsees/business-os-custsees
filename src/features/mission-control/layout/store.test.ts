import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  isDefaultArrangement,
  isSaneLayout,
  mcLayoutKey,
  moveWidgetInLayout,
  readPersistedLayout,
  reconcileLayout,
  resetPersistedLayout,
  resizeWidgetInLayout,
  writePersistedLayout,
  type GlanceLayout,
  type GlanceLayoutItem,
} from './store'

const LAYOUT: GlanceLayout = {
  lg: [{ i: 'momentum', x: 0, y: 0, w: 2, h: 2 }],
  sm: [{ i: 'momentum', x: 0, y: 0, w: 2, h: 1 }],
  xs: [{ i: 'momentum', x: 0, y: 0, w: 1, h: 2 }],
}

describe('mcLayoutKey', () => {
  it('is namespaced separately from the skin cookie and demo-mode keys', () => {
    const key = mcLayoutKey('widgets')
    expect(key).toBe('business-os-mc-layout:widgets')
    expect(key).not.toBe('business-os-mc-skin')
    expect(key.startsWith('business-os-demo:')).toBe(false)
  })

  it('produces a distinct key per skin', () => {
    expect(mcLayoutKey('paper')).not.toBe(mcLayoutKey('widgets'))
    expect(mcLayoutKey('widgets')).not.toBe(mcLayoutKey('hud'))
  })
})

describe('readPersistedLayout', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns null for empty storage', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => null } })
    expect(readPersistedLayout('widgets')).toBeNull()
  })

  it('returns null for malformed JSON rather than throwing', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => '{not json', removeItem: vi.fn() } })
    expect(() => readPersistedLayout('widgets')).not.toThrow()
    expect(readPersistedLayout('widgets')).toBeNull()
  })

  it('returns null for well-formed JSON that is not a GlanceLayout', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => JSON.stringify({ lg: [], sm: [] }), removeItem: vi.fn() } })
    expect(readPersistedLayout('widgets')).toBeNull()
  })

  it('returns null outside the browser (no window)', () => {
    expect(readPersistedLayout('widgets')).toBeNull()
  })

  it('returns a well-formed persisted layout', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => JSON.stringify(LAYOUT) } })
    expect(readPersistedLayout('widgets')).toEqual(LAYOUT)
  })

  it('rejects a shape-valid layout whose tiles overlap, and removes it from storage', () => {
    const overlapping: GlanceLayout = {
      lg: [
        { i: 'momentum', x: 0, y: 0, w: 2, h: 2 },
        { i: 'priorities', x: 1, y: 0, w: 2, h: 1 }, // overlaps momentum
      ],
      sm: LAYOUT.sm,
      xs: LAYOUT.xs,
    }
    const removeItem = vi.fn()
    vi.stubGlobal('window', { localStorage: { getItem: () => JSON.stringify(overlapping), removeItem } })

    expect(readPersistedLayout('widgets')).toBeNull()
    expect(removeItem).toHaveBeenCalledWith('business-os-mc-layout:widgets')
  })

  it('rejects a layout with a negative coordinate, and removes it from storage', () => {
    const negative: GlanceLayout = {
      lg: [{ i: 'momentum', x: -1, y: 0, w: 2, h: 2 }],
      sm: LAYOUT.sm,
      xs: LAYOUT.xs,
    }
    const removeItem = vi.fn()
    vi.stubGlobal('window', { localStorage: { getItem: () => JSON.stringify(negative), removeItem } })

    expect(readPersistedLayout('widgets')).toBeNull()
    expect(removeItem).toHaveBeenCalledWith('business-os-mc-layout:widgets')
  })
})

describe('isSaneLayout', () => {
  it('accepts a layout whose tiles do not overlap at any breakpoint', () => {
    expect(isSaneLayout(LAYOUT)).toBe(true)
  })

  it('rejects overlapping tiles at any single breakpoint, even if the others are fine', () => {
    const badXs: GlanceLayout = {
      lg: LAYOUT.lg,
      sm: LAYOUT.sm,
      xs: [
        { i: 'momentum', x: 0, y: 0, w: 1, h: 1 },
        { i: 'priorities', x: 0, y: 0, w: 1, h: 1 }, // same cell
      ],
    }
    expect(isSaneLayout(badXs)).toBe(false)
  })

  it('rejects a zero or negative width/height', () => {
    expect(isSaneLayout({ lg: [{ i: 'momentum', x: 0, y: 0, w: 0, h: 2 }], sm: LAYOUT.sm, xs: LAYOUT.xs })).toBe(false)
    expect(isSaneLayout({ lg: [{ i: 'momentum', x: 0, y: 0, w: 2, h: -1 }], sm: LAYOUT.sm, xs: LAYOUT.xs })).toBe(false)
  })

  it('rejects a negative x or y', () => {
    expect(isSaneLayout({ lg: [{ i: 'momentum', x: 0, y: -1, w: 2, h: 2 }], sm: LAYOUT.sm, xs: LAYOUT.xs })).toBe(false)
  })

  it('accepts adjacent (touching but not overlapping) tiles', () => {
    const adjacent: GlanceLayout = {
      lg: [
        { i: 'momentum', x: 0, y: 0, w: 2, h: 2 },
        { i: 'priorities', x: 2, y: 0, w: 2, h: 2 },
      ],
      sm: LAYOUT.sm,
      xs: LAYOUT.xs,
    }
    expect(isSaneLayout(adjacent)).toBe(true)
  })
})

describe('writePersistedLayout / resetPersistedLayout', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('writes under the skin-scoped key', () => {
    const setItem = vi.fn()
    vi.stubGlobal('window', { localStorage: { setItem } })

    writePersistedLayout('hud', LAYOUT)

    expect(setItem).toHaveBeenCalledWith('business-os-mc-layout:hud', JSON.stringify(LAYOUT))
  })

  it('is a no-op outside the browser', () => {
    expect(() => writePersistedLayout('hud', LAYOUT)).not.toThrow()
    expect(() => resetPersistedLayout('hud')).not.toThrow()
  })

  it('removes only the targeted skin\'s key', () => {
    const removeItem = vi.fn()
    vi.stubGlobal('window', { localStorage: { removeItem } })

    resetPersistedLayout('paper')

    expect(removeItem).toHaveBeenCalledWith('business-os-mc-layout:paper')
  })
})

describe('reconcileLayout', () => {
  const defaultLayout: GlanceLayout = {
    lg: [
      { i: 'momentum', x: 0, y: 0, w: 2, h: 2 },
      { i: 'priorities', x: 2, y: 0, w: 2, h: 1 },
    ],
    sm: [
      { i: 'momentum', x: 0, y: 0, w: 2, h: 1 },
      { i: 'priorities', x: 0, y: 1, w: 2, h: 1 },
    ],
    xs: [
      { i: 'momentum', x: 0, y: 0, w: 1, h: 2 },
      { i: 'priorities', x: 0, y: 2, w: 1, h: 1 },
    ],
  }

  it('leaves a persisted layout untouched when it already has every widget', () => {
    const persisted: GlanceLayout = defaultLayout
    expect(reconcileLayout(persisted, defaultLayout)).toEqual(defaultLayout)
  })

  it('appends a widget id the persisted layout is missing, at every breakpoint, instead of throwing', () => {
    const persisted: GlanceLayout = {
      lg: [{ i: 'momentum', x: 0, y: 0, w: 2, h: 2 }],
      sm: [{ i: 'momentum', x: 0, y: 0, w: 2, h: 1 }],
      xs: [{ i: 'momentum', x: 0, y: 0, w: 1, h: 2 }],
    }

    const result = reconcileLayout(persisted, defaultLayout)

    expect(result.lg.map((item) => item.i)).toEqual(['momentum', 'priorities'])
    expect(result.sm.map((item) => item.i)).toEqual(['momentum', 'priorities'])
    expect(result.xs.map((item) => item.i)).toEqual(['momentum', 'priorities'])
  })

  it('does not duplicate a widget id the persisted layout already has', () => {
    const result = reconcileLayout(defaultLayout, defaultLayout)
    expect(result.lg).toHaveLength(2)
  })
})

function overlaps(a: GlanceLayoutItem, b: GlanceLayoutItem): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function hasNoOverlaps(items: GlanceLayoutItem[]): boolean {
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (overlaps(items[i], items[j])) return false
    }
  }
  return true
}

describe('moveWidgetInLayout', () => {
  const cols = 4
  const twoUpTop: GlanceLayoutItem[] = [
    { i: 'momentum', x: 0, y: 0, w: 2, h: 2 },
    { i: 'priorities', x: 2, y: 0, w: 2, h: 1 },
  ]

  it('moving right into an occupied cell pushes the occupant away instead of overlapping it', () => {
    const result = moveWidgetInLayout(twoUpTop, 'momentum', 'right', cols)
    expect(hasNoOverlaps(result)).toBe(true)
    const moved = result.find((it) => it.i === 'momentum')
    expect(moved?.x).toBe(1)
  })

  it('clamps "up" so an item never moves to a negative y', () => {
    const result = moveWidgetInLayout(twoUpTop, 'momentum', 'up', cols)
    const moved = result.find((it) => it.i === 'momentum')
    expect(moved?.y).toBe(0)
  })

  it('clamps "left" so an item never moves to a negative x', () => {
    const result = moveWidgetInLayout(twoUpTop, 'momentum', 'left', cols)
    const moved = result.find((it) => it.i === 'momentum')
    expect(moved?.x).toBe(0)
  })

  it('clamps "right" so an item never moves past the grid\'s own column count', () => {
    const result = moveWidgetInLayout(twoUpTop, 'priorities', 'right', cols)
    const moved = result.find((it) => it.i === 'priorities')
    // priorities is w:2 in a 4-col grid — rightmost legal x is 2 (2+2=4)
    expect(moved && moved.x + moved.w).toBeLessThanOrEqual(cols)
  })

  it('is a no-op for an id the layout does not contain', () => {
    const result = moveWidgetInLayout(twoUpTop, 'deadlines', 'right', cols)
    expect(result).toBe(twoUpTop)
  })

  it('moving down never leaves an overlap behind', () => {
    const result = moveWidgetInLayout(twoUpTop, 'momentum', 'down', cols)
    expect(hasNoOverlaps(result)).toBe(true)
  })
})

describe('resizeWidgetInLayout', () => {
  const cols = 4
  const sideBySide: GlanceLayoutItem[] = [
    { i: 'momentum', x: 0, y: 0, w: 2, h: 2 },
    { i: 'priorities', x: 2, y: 0, w: 2, h: 1 },
  ]

  it('growing increases both width and height by one grid unit', () => {
    const result = resizeWidgetInLayout(sideBySide, 'momentum', 'grow', cols)
    const grown = result.find((it) => it.i === 'momentum')
    expect(grown?.w).toBe(3)
    expect(grown?.h).toBe(3)
  })

  it('growing clamps width so the item never exceeds the grid\'s own column count', () => {
    // priorities starts at x:2, w:2 in a 4-col grid — width cannot grow past 2
    const result = resizeWidgetInLayout(sideBySide, 'priorities', 'grow', cols)
    const grown = result.find((it) => it.i === 'priorities')
    expect(grown && grown.x + grown.w).toBeLessThanOrEqual(cols)
  })

  it('shrinking decreases both width and height by one grid unit, floored at 1', () => {
    const oneByOne: GlanceLayoutItem[] = [{ i: 'momentum', x: 0, y: 0, w: 1, h: 1 }]
    const result = resizeWidgetInLayout(oneByOne, 'momentum', 'shrink', cols)
    const shrunk = result.find((it) => it.i === 'momentum')
    expect(shrunk?.w).toBe(1)
    expect(shrunk?.h).toBe(1)
  })

  it('growing one item never leaves an overlap behind — the neighbor is pushed, not covered', () => {
    const result = resizeWidgetInLayout(sideBySide, 'momentum', 'grow', cols)
    expect(hasNoOverlaps(result)).toBe(true)
  })

  it('is a no-op for an id the layout does not contain', () => {
    const result = resizeWidgetInLayout(sideBySide, 'deadlines', 'grow', cols)
    expect(result).toBe(sideBySide)
  })
})

describe('isDefaultArrangement', () => {
  const defaults: GlanceLayout = {
    lg: [
      { i: 'momentum', x: 0, y: 0, w: 2, h: 2 },
      { i: 'priorities', x: 2, y: 0, w: 2, h: 1 },
    ],
    sm: [{ i: 'momentum', x: 0, y: 0, w: 2, h: 1 }],
    xs: [{ i: 'momentum', x: 0, y: 0, w: 1, h: 2 }],
  }

  it('reports an identical arrangement as the default', () => {
    expect(isDefaultArrangement(structuredClone(defaults), defaults)).toBe(true)
  })

  it('ignores the moved/static bookkeeping react-grid-layout adds to touched items', () => {
    // This is the whole reason a plain deep-equal will not do: RGL hands back
    // items carrying these two extra fields, which describe nothing about the
    // arrangement itself.
    const fromRgl = {
      ...structuredClone(defaults),
      lg: defaults.lg.map((item) => ({ ...item, moved: false, static: false })),
    } as unknown as GlanceLayout
    expect(isDefaultArrangement(fromRgl, defaults)).toBe(true)
  })

  it('is order-insensitive — the same items listed differently are the same arrangement', () => {
    const reordered: GlanceLayout = { ...structuredClone(defaults), lg: [...defaults.lg].reverse() }
    expect(isDefaultArrangement(reordered, defaults)).toBe(true)
  })

  it('reports a moved tile as a customization', () => {
    const moved: GlanceLayout = {
      ...structuredClone(defaults),
      lg: [
        { i: 'momentum', x: 0, y: 0, w: 2, h: 2 },
        { i: 'priorities', x: 2, y: 1, w: 2, h: 1 },
      ],
    }
    expect(isDefaultArrangement(moved, defaults)).toBe(false)
  })

  it('reports a resized tile as a customization', () => {
    const resized: GlanceLayout = {
      ...structuredClone(defaults),
      lg: [
        { i: 'momentum', x: 0, y: 0, w: 2, h: 3 },
        { i: 'priorities', x: 2, y: 0, w: 2, h: 1 },
      ],
    }
    expect(isDefaultArrangement(resized, defaults)).toBe(false)
  })

  it('notices a change at a breakpoint other than the one on screen', () => {
    const xsChanged: GlanceLayout = {
      ...structuredClone(defaults),
      xs: [{ i: 'momentum', x: 0, y: 1, w: 1, h: 2 }],
    }
    expect(isDefaultArrangement(xsChanged, defaults)).toBe(false)
  })

  it('reports a differing item count as a customization', () => {
    const extra: GlanceLayout = {
      ...structuredClone(defaults),
      lg: [...defaults.lg, { i: 'deadlines', x: 0, y: 2, w: 1, h: 1 }],
    }
    expect(isDefaultArrangement(extra, defaults)).toBe(false)
  })
})
