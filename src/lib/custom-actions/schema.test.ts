import { describe, expect, it } from 'vitest'
import { actionDefinitionSchema, actionInputParamSchema, runtimeActorSchema } from './schema'

const input = {
  name: 'message',
  label: 'Message',
  description: 'The update to send',
  type: 'text',
  required: true,
  sample: 'Connection test',
}

describe('custom Action schemas', () => {
  it('accepts the bounded primitive input model', () => {
    expect(actionInputParamSchema.safeParse(input).success).toBe(true)
    expect(actionDefinitionSchema.safeParse({
      id: 'send_leadership_update',
      name: 'Send leadership update',
      description: 'Send a concise update.',
      provider: 'slack',
      method: 'POST',
      inputParams: [input],
    }).success).toBe(true)
  })

  it('rejects duplicate, unsafe, incomplete, or excess inputs', () => {
    const tooMany = Array.from({ length: 21 }, (_, index) => ({ ...input, name: `value_${index}` }))
    expect(actionDefinitionSchema.safeParse({ id: 'x', name: 'X', description: 'X', provider: 'generic', method: 'POST', inputParams: tooMany }).success).toBe(false)
    expect(actionDefinitionSchema.safeParse({ id: 'x', name: 'X', description: 'X', provider: 'generic', method: 'POST', inputParams: [input, input] }).success).toBe(false)
    expect(actionInputParamSchema.safeParse({ ...input, name: 'endpoint' }).success).toBe(false)
    expect(actionInputParamSchema.safeParse({ ...input, type: 'object' }).success).toBe(false)
    expect(actionInputParamSchema.safeParse({ ...input, sample: undefined }).success).toBe(false)
    expect(actionInputParamSchema.safeParse({ ...input, sample: 'https://hooks.slack.com/services/T000/B000/token' }).success).toBe(false)
    expect(actionDefinitionSchema.safeParse({ id: 'x', name: 'https://hooks.slack.com/services/T000/B000/token', description: 'X', provider: 'generic', method: 'POST', inputParams: [] }).success).toBe(false)
  })

  it('accepts only trusted actor/source combinations', () => {
    expect(runtimeActorSchema.safeParse({ source: 'agent', actor: { kind: 'user', userId: '00000000-0000-4000-8000-000000000001' } }).success).toBe(true)
    expect(runtimeActorSchema.safeParse({ source: 'agent', actor: { kind: 'channel', channel: 'telegram' } }).success).toBe(true)
    expect(runtimeActorSchema.safeParse({ source: 'cron', actor: { kind: 'system', reason: 'cron' } }).success).toBe(true)
    expect(runtimeActorSchema.safeParse({ source: 'cron', actor: { kind: 'user', userId: '00000000-0000-4000-8000-000000000001' } }).success).toBe(false)
  })
})
