import { describe, it, expect } from 'vitest'
import { nextStatusForBuild } from './build-status'

describe('nextStatusForBuild', () => {
  it('raises a fresh job into development without confirmation', () => {
    expect(nextStatusForBuild('not_started')).toEqual({ status: 'in_development', needsConfirm: false })
  })

  it('sends no status for a job already in development (no redundant event)', () => {
    const d = nextStatusForBuild('in_development')
    expect(d.status).toBeUndefined()
    expect(d.needsConfirm).toBe(false)
  })

  it('never demotes a live job without an explicit confirm', () => {
    expect(nextStatusForBuild('live')).toEqual({ status: 'in_development', needsConfirm: true })
  })
})
