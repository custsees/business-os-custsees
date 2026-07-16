import http, { type IncomingMessage, type ServerResponse } from 'node:http'
import { config } from '../config.js'
import { log } from '../log.js'

export type RouteHandler = (
  req: IncomingMessage,
  res: ServerResponse,
  params: Record<string, string>,
) => Promise<void> | void

interface Route {
  method: string
  segments: string[]
  handler: RouteHandler
}

const routes: Route[] = []

export function route(method: string, pattern: string, handler: RouteHandler): void {
  routes.push({ method, segments: pattern.split('/').filter(Boolean), handler })
}

function match(method: string, url: string): { handler: RouteHandler; params: Record<string, string> } | null {
  const pathname = url.split('?')[0]
  const parts = pathname.split('/').filter(Boolean)
  for (const r of routes) {
    if (r.method !== method || r.segments.length !== parts.length) continue
    const params: Record<string, string> = {}
    let ok = true
    for (let i = 0; i < parts.length; i++) {
      const seg = r.segments[i]
      if (seg.startsWith(':')) params[seg.slice(1)] = decodeURIComponent(parts[i])
      else if (seg !== parts[i]) { ok = false; break }
    }
    if (ok) return { handler: r.handler, params }
  }
  return null
}

const MAX_BODY = 10 * 1024 * 1024

export async function readJson<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_BODY) throw new Error('body too large')
    chunks.push(chunk as Buffer)
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw.trim()) return {} as T
  return JSON.parse(raw) as T
}

export function json(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(payload)
}

function authorized(req: IncomingMessage): boolean {
  const header = req.headers.authorization ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  return token.length > 0 && token === config.OPENCLAW_GATEWAY_TOKEN
}

export function createServer(): http.Server {
  return http.createServer(async (req, res) => {
    const method = req.method ?? 'GET'
    const url = req.url ?? '/'
    if (url === '/healthz') {
      json(res, 200, { ok: true, uptime: process.uptime() })
      return
    }
    if (!authorized(req)) {
      json(res, 401, { error: 'unauthorized' })
      return
    }
    const found = match(method, url)
    if (!found) {
      json(res, 404, { error: 'not found', method, url })
      return
    }
    try {
      await found.handler(req, res, found.params)
    } catch (err) {
      log.error({ err, method, url }, 'unhandled route error')
      if (!res.headersSent) json(res, 500, { error: err instanceof Error ? err.message : 'internal error' })
      else res.end()
    }
  })
}
