import { route, json } from '../server.js'
import { listSdkSessions, sessionMessages } from '../../sessions/transcripts.js'

export function registerSessionRoutes(): void {
  route('GET', '/sessions', async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://daemon')
    const limit = Math.min(Number(url.searchParams.get('limit') ?? 30) || 30, 200)
    json(res, 200, { sessions: await listSdkSessions(limit) })
  })

  route('GET', '/sessions/:id/messages', async (_req, res, params) => {
    try {
      json(res, 200, { messages: await sessionMessages(params.id) })
    } catch {
      json(res, 404, { error: 'session not found', sessionId: params.id })
    }
  })
}
