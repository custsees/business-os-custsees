import { describe, expect, it } from 'vitest'
import {
  HARNESS_INTRO_STORAGE_KEY,
  markHarnessIntroSeen,
  readHarnessIntroSeen,
  selectedHarnessStop,
  shouldPlayHarnessIntro,
} from './harness-journey'

describe('harness journey state', () => {
  it('maps only primary tabs to rail stops', () => {
    expect(selectedHarnessStop('agents')).toBe('agents')
    expect(selectedHarnessStop('credentials')).toBe('automations')
  })

  it('plays only for an unseen session without reduced motion', () => {
    expect(shouldPlayHarnessIntro({ reducedMotion: false, introSeen: false })).toBe(true)
    expect(shouldPlayHarnessIntro({ reducedMotion: true, introSeen: false })).toBe(false)
    expect(shouldPlayHarnessIntro({ reducedMotion: false, introSeen: true })).toBe(false)
  })

  it('records and reads the session flag', () => {
    const values = new Map<string, string>()
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) }
    expect(readHarnessIntroSeen(storage)).toBe(false)
    markHarnessIntroSeen(storage)
    expect(values.get(HARNESS_INTRO_STORAGE_KEY)).toBe('1')
    expect(readHarnessIntroSeen(storage)).toBe(true)
  })

  it('treats unavailable storage as safely unseen', () => {
    const unavailable = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(readHarnessIntroSeen(unavailable)).toBe(false)
    expect(() => markHarnessIntroSeen(unavailable)).not.toThrow()
  })
})
