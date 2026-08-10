import { describe, expect, it } from 'vitest'
import { deriveLifecycleState, isActivationReady } from './state'
import { toPublicCustomAction } from './projection'

describe('Action state and public projections', () => {
  it('derives lifecycle and activation readiness from current test evidence', () => {
    const ready = { endpointConfigured: true, isActive: false, revokedAt: null, definitionVersion: 2, lastTestedVersion: 2, lastTestOk: true }
    expect(deriveLifecycleState(ready)).toBe('ready')
    expect(isActivationReady(ready)).toBe(true)
    expect(deriveLifecycleState({ ...ready, definitionVersion: 3 })).toBe('stale')
  })

  it('projects only explicit public fields', () => {
    const projected = toPublicCustomAction({ id: 'send_update', name: 'Send update', description: 'Safe', provider: 'slack', input_params: [], endpoint_ciphertext: 'secret', endpoint_iv: 'iv', endpoint_tag: 'tag' })
    expect(projected).toEqual({ id: 'send_update', name: 'Send update', description: 'Safe', provider: 'slack', inputParams: [] })
    expect(JSON.stringify(projected)).not.toContain('secret')
  })
})
