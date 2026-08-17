import { describe, expect, it } from 'vitest'
import { directEffectSubLimit } from './rate-limit-policy'

describe('directEffectSubLimit', () => {
  it('applies the generic default for a direct_effect tool with no override', () => {
    expect(directEffectSubLimit('composio', 'GMAIL_SEND_EMAIL')).toBe(20)
  })

  it('applies a materially tighter ceiling to Dapta\'s create_voice_agent — billable and non-idempotent', () => {
    const limit = directEffectSubLimit('dapta', 'create_voice_agent')
    expect(limit).toBe(3)
    expect(limit).toBeLessThan(directEffectSubLimit('composio', 'GMAIL_SEND_EMAIL'))
  })

  it('does not apply the create_voice_agent override to a different Dapta tool', () => {
    expect(directEffectSubLimit('dapta', 'some_other_direct_effect_tool')).toBe(20)
  })
})
