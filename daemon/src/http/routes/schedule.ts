import { route, json, readJson } from '../server.js'
import { scheduler } from '../../scheduler/scheduler.js'

const VALID_ACTIONS = new Set(['run', 'pause', 'resume'])

export function registerScheduleRoutes(): void {
  route('GET', '/schedule', (_req, res) => {
    json(res, 200, scheduler.list())
  })

  route('POST', '/schedule/:id/:action', (_req, res, params) => {
    const { id, action } = params
    if (!VALID_ACTIONS.has(action)) {
      json(res, 400, { error: `acción inválida: ${action}` })
      return
    }
    if (!scheduler.has(id)) {
      json(res, 404, { error: `job no encontrado: ${id}` })
      return
    }
    let ok = false
    if (action === 'run') ok = scheduler.runNow(id)
    else if (action === 'pause') ok = scheduler.pause(id)
    else if (action === 'resume') ok = scheduler.resume(id)
    json(res, 200, { ok, id, action })
  })

  // Crea un job nuevo. Body = cronJobSchema completo (id incluido).
  route('POST', '/schedule', async (req, res) => {
    const body = await readJson(req)
    const result = scheduler.create(body)
    if (!result.ok) {
      json(res, result.status, { error: result.error })
      return
    }
    json(res, 201, { ok: true })
  })

  // Edita un job existente. Body = patch parcial; id inmutable (viene de la URL).
  route('PUT', '/schedule/:id', async (req, res, params) => {
    const body = await readJson(req)
    const result = scheduler.update(params.id, body)
    if (!result.ok) {
      json(res, result.status, { error: result.error })
      return
    }
    json(res, 200, { ok: true })
  })

  route('DELETE', '/schedule/:id', (_req, res, params) => {
    const result = scheduler.remove(params.id)
    if (!result.ok) {
      json(res, result.status, { error: result.error })
      return
    }
    json(res, 200, { ok: true })
  })
}
