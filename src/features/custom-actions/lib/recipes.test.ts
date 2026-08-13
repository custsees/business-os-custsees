import { describe, expect, it } from 'vitest'
import { CUSTOM_ACTION_RECIPES, getCustomActionRecipe } from './recipes'

describe('custom Action recipe catalog', () => {
  it('contains the six launch recipes with truthful send-only boundaries', () => {
    expect(CUSTOM_ACTION_RECIPES.map((recipe) => recipe.id)).toEqual(['slack', 'discord', 'zapier', 'make', 'n8n', 'generic'])
    expect(getCustomActionRecipe('slack')?.sendOnly).toBe(true)
    expect(getCustomActionRecipe('generic')?.limitationKey).toBe('outboundOnly')
  })

  it('enforces stable provider hosts and public HTTPS-shaped destinations', () => {
    expect(getCustomActionRecipe('slack')?.validateEndpoint('https://hooks.slack.com/services/T/B/token')).toBe(true)
    expect(getCustomActionRecipe('slack')?.validateEndpoint('https://example.com/services/T/B/token')).toBe(false)
    expect(getCustomActionRecipe('discord')?.validateEndpoint('https://discord.com/api/webhooks/123/token')).toBe(true)
    expect(getCustomActionRecipe('zapier')?.validateEndpoint('https://hooks.zapier.com/hooks/catch/1/abc/')).toBe(true)
    expect(getCustomActionRecipe('make')?.validateEndpoint('https://hook.us1.make.com/abc')).toBe(true)
    expect(getCustomActionRecipe('n8n')?.validateEndpoint('http://n8n.example.test/webhook/a')).toBe(false)
    expect(getCustomActionRecipe('generic')?.validateEndpoint('https://user:pass@example.test/hook')).toBe(false)
  })
})
