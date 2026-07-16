import { route, json } from '../server.js'
import { config } from '../../config.js'
import { MODELS, EFFORTS, getOverrides } from '../../agent/commands.js'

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

  route('GET', '/models', (_req, res) => {
    const { model } = getOverrides()
    json(res, 200, { models: MODELS, current: model })
  })

  route('GET', '/efforts', (_req, res) => {
    const { effort } = getOverrides()
    json(res, 200, { efforts: EFFORTS, current: effort })
  })
}
