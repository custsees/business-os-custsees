import type { IncomingMessage } from 'node:http'
import { route, json } from '../server.js'
import { EFFORTS, getOverrides, modelDescription, effortDescription } from '../../agent/commands.js'
import { getModelCatalogSync, getModelCatalogFresh } from '../../agent/model-catalog.js'
import { resolveLocale, type Locale } from '../../i18n.js'
import { registry } from '../../agent/registry.js'

/** La app manda ?locale=es|en (ver getLocale() app-side); sin query o inválido ⇒ config.DEFAULT_LOCALE. */
function localeFromQuery(req: IncomingMessage): Locale {
  const url = new URL(req.url ?? '/', 'http://internal')
  return resolveLocale(url.searchParams.get('locale'))
}

/** model/effort ahora son overrides POR AGENTE (PRP multi-agent 02) — ?agentId= opcional, sin picker de agente todavía la app siempre pregunta por el default. */
function agentFromQuery(req: IncomingMessage) {
  const url = new URL(req.url ?? '/', 'http://internal')
  return registry.resolve(url.searchParams.get('agentId') ?? undefined)
}

export function registerModelRoutes(): void {
  route('GET', '/model', (req, res) => {
    const agent = agentFromQuery(req)
    const { model } = getOverrides(agent)
    // Lectura síncrona (cache), no dispara red — este endpoint alimenta un
    // status rápido (ChatPanel/Header), no un picker que deba estar al día
    // al segundo.
    const entry = getModelCatalogSync().models.find((m) => m.value === model)
    json(res, 200, {
      model,
      displayName: entry?.displayName ?? model,
      override: model !== agent.model,
    })
  })

  route('GET', '/models', async (req, res) => {
    const locale = localeFromQuery(req)
    const { model } = getOverrides(agentFromQuery(req))
    const catalog = await getModelCatalogFresh()
    const models = catalog.models.map((m) => ({ ...m, description: modelDescription(m.value, locale) }))
    json(res, 200, { models, current: model, discovery: catalog.discovery })
  })

  // POST /models/refresh — fuerza una consulta a Anthropic /v1/models
  // ignorando el cache de 6h (botón "Buscar modelos nuevos" en Capabilities →
  // Agents). Devuelve la misma forma que GET /models.
  route('POST', '/models/refresh', async (req, res) => {
    const locale = localeFromQuery(req)
    const { model } = getOverrides(agentFromQuery(req))
    const catalog = await getModelCatalogFresh({ force: true })
    const models = catalog.models.map((m) => ({ ...m, description: modelDescription(m.value, locale) }))
    json(res, 200, { models, current: model, discovery: catalog.discovery })
  })

  route('GET', '/efforts', (req, res) => {
    const locale = localeFromQuery(req)
    const { effort } = getOverrides(agentFromQuery(req))
    const efforts = EFFORTS.map((e) => ({ ...e, description: effortDescription(e.value, locale) }))
    json(res, 200, { efforts, current: effort })
  })
}
