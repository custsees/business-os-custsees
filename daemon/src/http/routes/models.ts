import type { IncomingMessage } from 'node:http'
import { route, json } from '../server.js'
import { config } from '../../config.js'
import { MODELS, EFFORTS, getOverrides, modelDescription, effortDescription } from '../../agent/commands.js'
import { resolveLocale, type Locale } from '../../i18n.js'

/** La app manda ?locale=es|en (ver getLocale() app-side); sin query o inválido ⇒ config.DEFAULT_LOCALE. */
function localeFromQuery(req: IncomingMessage): Locale {
  const url = new URL(req.url ?? '/', 'http://internal')
  return resolveLocale(url.searchParams.get('locale'))
}

export function registerModelRoutes(): void {
  route('GET', '/model', (_req, res) => {
    const { model } = getOverrides()
    const entry = MODELS.find((m) => m.value === model)
    json(res, 200, {
      model,
      displayName: entry?.displayName ?? model,
      override: model !== config.AGENT_MODEL,
    })
  })

  route('GET', '/models', (req, res) => {
    const locale = localeFromQuery(req)
    const { model } = getOverrides()
    const models = MODELS.map((m) => ({ ...m, description: modelDescription(m.value, locale) }))
    json(res, 200, { models, current: model })
  })

  route('GET', '/efforts', (req, res) => {
    const locale = localeFromQuery(req)
    const { effort } = getOverrides()
    const efforts = EFFORTS.map((e) => ({ ...e, description: effortDescription(e.value, locale) }))
    json(res, 200, { efforts, current: effort })
  })
}
