import { describe, expect, it } from 'vitest'
import { checkDaptaAttemptLimit } from './rate-limit'

describe('checkDaptaAttemptLimit', () => {
  it('allows the first several attempts for a fresh user id, then refuses further attempts within the same window', () => {
    const userId = `user-${Math.random()}`
    for (let i = 0; i < 5; i += 1) {
      expect(checkDaptaAttemptLimit(userId).allowed).toBe(true)
    }
    const sixth = checkDaptaAttemptLimit(userId)
    expect(sixth.allowed).toBe(false)
    expect(sixth.retryAfterMs).toBeGreaterThan(0)
  })

  it('scopes the limit per user id — one user hitting the ceiling never blocks another', () => {
    const blocked = `blocked-${Math.random()}`
    for (let i = 0; i < 6; i += 1) checkDaptaAttemptLimit(blocked)
    expect(checkDaptaAttemptLimit(blocked).allowed).toBe(false)

    const other = `other-${Math.random()}`
    expect(checkDaptaAttemptLimit(other).allowed).toBe(true)
  })
})
