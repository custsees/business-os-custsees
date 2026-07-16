import { route, json } from '../server.js'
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
}
