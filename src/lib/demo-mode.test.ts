import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEMO_SURFACES,
  demoStoreKey,
  resetAllDemoSurfaces,
  resetDemoSurface,
  resolveDemoMode,
  type DemoSurfaceId,
} from './demo-mode'

describe('resolveDemoMode', () => {
  it('is on only for the literal string "1"', () => {
    expect(resolveDemoMode('1')).toBe(true)
  })

  it('is off for absent, empty, malformed, or truthy-looking values', () => {
    expect(resolveDemoMode(undefined)).toBe(false)
    expect(resolveDemoMode(null)).toBe(false)
    expect(resolveDemoMode('')).toBe(false)
    expect(resolveDemoMode('0')).toBe(false)
    expect(resolveDemoMode('true')).toBe(false)
    expect(resolveDemoMode('yes')).toBe(false)
  })
})

describe('demoStoreKey', () => {
  it('produces a distinct key for every registered surface', () => {
    const keys = DEMO_SURFACES.map((surface) => demoStoreKey(surface))
    expect(new Set(keys).size).toBe(DEMO_SURFACES.length)
  })

  it('never collides with the pre-existing mission-control or skin keys', () => {
    for (const surface of DEMO_SURFACES) {
      const key = demoStoreKey(surface)
      expect(key).not.toBe('business-os-mission-control')
      expect(key).not.toBe('business-os-mc-skin')
    }
  })

  it('is namespaced under the same "business-os-demo" prefix for every surface', () => {
    for (const surface of DEMO_SURFACES) {
      expect(demoStoreKey(surface).startsWith('business-os-demo:')).toBe(true)
    }
  })
})

describe('resetDemoSurface / resetAllDemoSurfaces', () => {
  const surface: DemoSurfaceId = 'board'

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('removes only the targeted surface\'s key', () => {
    const removeItem = vi.fn()
    vi.stubGlobal('window', { localStorage: { removeItem } })

    resetDemoSurface(surface)

    expect(removeItem).toHaveBeenCalledTimes(1)
    expect(removeItem).toHaveBeenCalledWith(demoStoreKey(surface))
  })

  it('is a no-op outside the browser (no window)', () => {
    expect(() => resetDemoSurface(surface)).not.toThrow()
  })

  it('resetAllDemoSurfaces clears every registered surface\'s key', () => {
    const removeItem = vi.fn()
    vi.stubGlobal('window', { localStorage: { removeItem } })

    resetAllDemoSurfaces()

    expect(removeItem).toHaveBeenCalledTimes(DEMO_SURFACES.length)
    for (const surface of DEMO_SURFACES) {
      expect(removeItem).toHaveBeenCalledWith(demoStoreKey(surface))
    }
  })
})
