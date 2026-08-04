import { route, json } from '../server.js'
import { probeUsage } from '../../agent/usage-probe.js'
import { peekLastRateLimitEvent } from '../../agent/rate-limit-store.js'

// GET /usage/limits + POST /usage/limits/refresh (PRP 27) — cupo de la
// suscripción (o su ausencia, honesta) + el último rate_limit_event visto en
// cualquier turno. Consumidas por GET /api/deck/usage (app) y por el cron
// usage-watch.
export function registerUsageRoutes(): void {
  route('GET', '/usage/limits', async (_req, res) => {
    const probe = await probeUsage()
    json(res, 200, { ...probe, lastEvent: peekLastRateLimitEvent() })
  })

  route('POST', '/usage/limits/refresh', async (_req, res) => {
    const probe = await probeUsage({ force: true })
    json(res, 200, { ...probe, lastEvent: peekLastRateLimitEvent() })
  })
}
