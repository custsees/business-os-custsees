import { describe, expect, it } from 'vitest'
import { renderTemplate, validateTemplate } from './template'

describe('structured Action templates', () => {
  it('renders whole typed tokens and embedded string tokens', () => {
    const template = { message: 'Hello {{name}}', approved: '{{approved}}', count: '{{count}}' }
    expect(validateTemplate(template, new Set(['name', 'approved', 'count']))).toEqual([])
    expect(renderTemplate(template, { name: 'Ada', approved: true, count: 2 })).toEqual({ message: 'Hello Ada', approved: true, count: 2 })
  })

  it('rejects undeclared tokens, tokenized object keys, and invalid embedded primitive values', () => {
    expect(validateTemplate({ '{{name}}': 'value' }, new Set(['name']))).toContain('tokenized_object_key')
    expect(validateTemplate({ message: '{{missing}}' }, new Set(['name']))).toContain('undeclared_token:missing')
    expect(() => renderTemplate({ message: 'Value: {{approved}}' }, { approved: true })).toThrow('invalid_embedded_token')
  })
})
