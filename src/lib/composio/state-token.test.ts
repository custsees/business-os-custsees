import { describe, expect, it } from 'vitest'
import { generateStateToken, isStateTokenValid } from './state-token'

describe('generateStateToken', () => {
  it('produces unique, non-empty tokens', () => {
    const a = generateStateToken()
    const b = generateStateToken()
    expect(a).not.toBe(b)
    expect(a.length).toBeGreaterThan(16)
  })
})

describe('isStateTokenValid', () => {
  const future = new Date(Date.now() + 60_000).toISOString()
  const past = new Date(Date.now() - 60_000).toISOString()

  it('accepts a matching, unexpired token', () => {
    expect(isStateTokenValid({ storedToken: 'abc', storedExpiresAt: future, providedToken: 'abc' })).toBe(true)
  })

  it('rejects an expired token', () => {
    expect(isStateTokenValid({ storedToken: 'abc', storedExpiresAt: past, providedToken: 'abc' })).toBe(false)
  })

  it('rejects a mismatched token', () => {
    expect(isStateTokenValid({ storedToken: 'abc', storedExpiresAt: future, providedToken: 'xyz' })).toBe(false)
  })

  it('rejects when any field is missing', () => {
    expect(isStateTokenValid({ storedToken: null, storedExpiresAt: future, providedToken: 'abc' })).toBe(false)
    expect(isStateTokenValid({ storedToken: 'abc', storedExpiresAt: null, providedToken: 'abc' })).toBe(false)
    expect(isStateTokenValid({ storedToken: 'abc', storedExpiresAt: future, providedToken: null })).toBe(false)
    expect(isStateTokenValid({ storedToken: undefined, storedExpiresAt: undefined, providedToken: undefined })).toBe(false)
  })

  it('rejects a malformed stored expiry rather than throwing', () => {
    expect(isStateTokenValid({ storedToken: 'abc', storedExpiresAt: 'not-a-date', providedToken: 'abc' })).toBe(false)
  })
})
