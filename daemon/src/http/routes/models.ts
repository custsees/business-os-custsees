import type { IncomingMessage } from 'node:http'
import { route, json } from '../server.js'
import { MODELS, EFFORTS, getOverrides, modelDescription, effortDescription } from '../../agent/commands.js'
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
    const entry = MODELS.find((m) => m.value === model)
    json(res, 200, {
      model,
      displayName: entry?.displayName ?? model,
      override: model !== agent.model,
    })
  })

  route('GET', '/models', (req, res) => {
    const locale = localeFromQuery(req)
    const { model } = getOverrides(agentFromQuery(req))
    const models = MODELS.map((m) => ({ ...m, description: modelDescription(m.value, locale) }))
    json(res, 200, { models, current: model })
  })

  route('GET', '/efforts', (req, res) => {
    const locale = localeFromQuery(req)
    const { effort } = getOverrides(agentFromQuery(req))
    const efforts = EFFORTS.map((e) => ({ ...e, description: effortDescription(e.value, locale) }))
    json(res, 200, { efforts, current: effort })
  })

  // Flota de agentes declarada en agents.json (PRP multi-agent 01). Sin ese
  // archivo, un único agente por defecto derivado del env — ver ../../agent/registry.ts.
  route('GET', '/agents', (_req, res) => {
    const agents = registry.list().map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      model: a.model,
      effort: a.effort,
      default: a.isDefault,
    }))
    json(res, 200, { agents })
  })
}
