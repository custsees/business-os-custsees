import { describe, it, expect } from 'vitest'
import { isReadyToGoLive } from './job-readiness'

describe('isReadyToGoLive', () => {
  it('is ready when every filed task is closed', () => {
    expect(isReadyToGoLive({ open: 0, total: 6 }, 'in_development')).toBe(true)
  })

  it('is NOT ready for a never-built job — the case the open count alone cannot see', () => {
    // 0 open reads identical to "finished" without the total; this is the
    // whole reason total_task_count exists.
    expect(isReadyToGoLive({ open: 0, total: 0 }, 'in_development')).toBe(false)
  })

  it('is NOT ready while work is still open', () => {
    expect(isReadyToGoLive({ open: 2, total: 6 }, 'in_development')).toBe(false)
    expect(isReadyToGoLive({ open: 6, total: 6 }, 'in_development')).toBe(false)
  })

  it('never nudges a job that is already live', () => {
    expect(isReadyToGoLive({ open: 0, total: 6 }, 'live')).toBe(false)
  })

  it('is ready even when the status still lags at not_started', () => {
    // Tasks exist and are done but the status was never advanced — exactly
    // the drift the nudge is meant to catch, not a reason to stay silent.
    expect(isReadyToGoLive({ open: 0, total: 6 }, 'not_started')).toBe(true)
  })

  it('is NOT ready when there is no project at all', () => {
    expect(isReadyToGoLive(null, 'in_development')).toBe(false)
    expect(isReadyToGoLive(null, 'not_started')).toBe(false)
  })
})
