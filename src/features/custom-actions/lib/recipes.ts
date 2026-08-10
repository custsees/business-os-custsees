import type { CustomActionInputParam } from '../types'

export const CUSTOM_ACTION_RECIPE_IDS = ['slack', 'discord', 'zapier', 'make', 'n8n', 'generic'] as const
export type CustomActionRecipeId = (typeof CUSTOM_ACTION_RECIPE_IDS)[number]

export interface CustomActionRecipe {
  id: CustomActionRecipeId
  provider: string
  method: 'GET' | 'POST' | 'PUT' | 'PATCH'
  sendOnly: boolean
  limitationKey: string
  inputParams: CustomActionInputParam[]
  requestTemplate: Record<string, unknown>
  validateEndpoint: (value: string) => boolean
}

const messageInput: CustomActionInputParam = {
  name: 'message',
  label: 'Message',
  description: 'The short update this Action sends.',
  type: 'text',
  required: true,
  sample: 'Business OS connection test',
}

function parseHttps(value: string): URL | null {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url : null
  } catch {
    return null
  }
}

function hostIs(value: string, hosts: readonly string[]): boolean {
  const url = parseHttps(value)
  return Boolean(url && hosts.includes(url.hostname.toLowerCase()))
}

export const CUSTOM_ACTION_RECIPES: readonly CustomActionRecipe[] = [
  {
    id: 'slack', provider: 'slack', method: 'POST', sendOnly: true, limitationKey: 'sendOnly', inputParams: [messageInput], requestTemplate: { text: '{{message}}' },
    validateEndpoint: (value) => hostIs(value, ['hooks.slack.com']) && /^\/services\/[^/]+\/[^/]+\/[^/]+/.test(new URL(value).pathname),
  },
  {
    id: 'discord', provider: 'discord', method: 'POST', sendOnly: true, limitationKey: 'sendOnly', inputParams: [messageInput], requestTemplate: { content: '{{message}}' },
    validateEndpoint: (value) => hostIs(value, ['discord.com', 'discordapp.com']) && /^\/api\/webhooks\/[^/]+\/[^/]+/.test(new URL(value).pathname),
  },
  {
    id: 'zapier', provider: 'zapier', method: 'POST', sendOnly: true, limitationKey: 'sendOnly', inputParams: [messageInput], requestTemplate: { message: '{{message}}' },
    validateEndpoint: (value) => hostIs(value, ['hooks.zapier.com']) && /^\/hooks\/catch\/[^/]+\/[^/]+\/?/.test(new URL(value).pathname),
  },
  {
    id: 'make', provider: 'make', method: 'POST', sendOnly: true, limitationKey: 'sendOnly', inputParams: [messageInput], requestTemplate: { message: '{{message}}' },
    validateEndpoint: (value) => {
      const url = parseHttps(value)
      return Boolean(url && /^hook\.(?:us\d+\.)?make\.com$/.test(url.hostname) && url.pathname.length > 1)
    },
  },
  {
    id: 'n8n', provider: 'n8n', method: 'POST', sendOnly: true, limitationKey: 'sendOnly', inputParams: [messageInput], requestTemplate: { message: '{{message}}' },
    validateEndpoint: (value) => Boolean(parseHttps(value)),
  },
  {
    id: 'generic', provider: 'generic', method: 'POST', sendOnly: false, limitationKey: 'outboundOnly', inputParams: [messageInput], requestTemplate: { message: '{{message}}' },
    validateEndpoint: (value) => Boolean(parseHttps(value)),
  },
]

export function getCustomActionRecipe(id: string | null | undefined): CustomActionRecipe | null {
  return CUSTOM_ACTION_RECIPES.find((recipe) => recipe.id === id) ?? null
}
