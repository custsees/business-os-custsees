import { describe, it, expect } from 'vitest'
import {
  MISSION_CONTROL_SKINS,
  DEFAULT_MISSION_CONTROL_SKIN,
  isMissionControlSkinId,
  resolveMissionControlSkin,
} from './registry'

describe('isMissionControlSkinId', () => {
  it('accepts every registered skin id', () => {
    for (const id of MISSION_CONTROL_SKINS) {
      expect(isMissionControlSkinId(id)).toBe(true)
    }
  })

  it('rejects unrecognized, malformed, and absent values', () => {
    expect(isMissionControlSkinId(undefined)).toBe(false)
    expect(isMissionControlSkinId(null)).toBe(false)
    expect(isMissionControlSkinId('')).toBe(false)
    expect(isMissionControlSkinId('Paper')).toBe(false)
    expect(isMissionControlSkinId('nope')).toBe(false)
  })
})

describe('DEFAULT_MISSION_CONTROL_SKIN', () => {
  it('is itself a registered skin id', () => {
    // Cheap on its own, but this is exactly the assertion that fails loudly
    // if a future PRP mistypes the default-flip (epic decision 3).
    expect(MISSION_CONTROL_SKINS).toContain(DEFAULT_MISSION_CONTROL_SKIN)
  })
})

describe('resolveMissionControlSkin', () => {
  it('passes through any registered id unchanged', () => {
    for (const id of MISSION_CONTROL_SKINS) {
      expect(resolveMissionControlSkin(id)).toBe(id)
    }
  })

  it('falls back to the default for unrecognized or absent cookie values', () => {
    expect(resolveMissionControlSkin(undefined)).toBe(DEFAULT_MISSION_CONTROL_SKIN)
    expect(resolveMissionControlSkin(null)).toBe(DEFAULT_MISSION_CONTROL_SKIN)
    expect(resolveMissionControlSkin('')).toBe(DEFAULT_MISSION_CONTROL_SKIN)
    expect(resolveMissionControlSkin('not-a-skin')).toBe(DEFAULT_MISSION_CONTROL_SKIN)
  })
})
