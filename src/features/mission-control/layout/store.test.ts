import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  mcLayoutKey,
  readPersistedLayout,
  reconcileLayout,
  resetPersistedLayout,
  writePersistedLayout,
  type GlanceLayout,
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
    vi.stubGlobal('window', { localStorage: { getItem: () => '{not json' } })
    expect(() => readPersistedLayout('widgets')).not.toThrow()
    expect(readPersistedLayout('widgets')).toBeNull()
  })

  it('returns null for well-formed JSON that is not a GlanceLayout', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => JSON.stringify({ lg: [], sm: [] }) } })
    expect(readPersistedLayout('widgets')).toBeNull()
  })

  it('returns null outside the browser (no window)', () => {
    expect(readPersistedLayout('widgets')).toBeNull()
  })

  it('returns a well-formed persisted layout', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => JSON.stringify(LAYOUT) } })
    expect(readPersistedLayout('widgets')).toEqual(LAYOUT)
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
