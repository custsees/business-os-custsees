import { describe, expect, it } from 'vitest'
import { actionDefinitionSchema } from './schema'
import { toPublicCustomAction } from './projection'

const sentinel = 'https://hooks.slack.com/services/T000/B000/unique-sentinel'
const base = {
  id: 'send_update', name: 'Send update', description: 'Send one update.', provider: 'generic', method: 'POST' as const,
  inputParams: [{ name: 'message', label: 'Message', description: 'The body.', type: 'text' as const, required: true, sample: 'hello' }],
}

describe('Connected Action secret non-disclosure boundary', () => {
  it.each([
    ['name', { ...base, name: sentinel }],
    ['description', { ...base, description: sentinel }],
    ['provider', { ...base, provider: sentinel }],
    ['input label', { ...base, inputParams: [{ ...base.inputParams[0], label: sentinel }] }],
    ['input description', { ...base, inputParams: [{ ...base.inputParams[0], description: sentinel }] }],
    ['input sample', { ...base, inputParams: [{ ...base.inputParams[0], sample: sentinel }] }],
  ])('rejects a recognized provider credential in public %s metadata before any persistence projection', (_field, candidate) => {
    const result = actionDefinitionSchema.safeParse(candidate)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues.some((issue) => issue.message === 'recognized_connection_secret')).toBe(true)
  })

  it('serializes only the allowlisted daemon fields even when a server row contains protected endpoint/template material', () => {
    const projected = toPublicCustomAction({
      id: 'send_update', name: 'Send update', description: 'Send one update.', provider: 'slack', input_params: [],
      endpoint_ciphertext: sentinel, endpoint_iv: sentinel, endpoint_tag: sentinel, request_template: { endpoint: sentinel }, query_template: { hook: sentinel },
    })
    expect(projected).toEqual({ id: 'send_update', name: 'Send update', description: 'Send one update.', provider: 'slack', inputParams: [] })
    expect(JSON.stringify(projected)).not.toContain('unique-sentinel')
    expect(JSON.stringify(projected)).not.toMatch(/ciphertext|endpoint|template|secret/i)
  })
})
