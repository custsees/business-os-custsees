import { config } from '../config.js'
import { log } from '../log.js'

export interface McResponse<T = unknown> {
  ok: boolean
  status: number
  body: T
}

/**
 * Cliente HTTP hacia la app Business OS (Mission Control).
 * Todas las llamadas llevan Bearer OPENCLAW_GATEWAY_TOKEN.
 */
export async function mcFetch<T = unknown>(
  path: string,
  init: { method?: string; body?: unknown; timeoutMs?: number; retries?: number } = {},
): Promise<McResponse<T>> {
  const { method = 'POST', body, timeoutMs = 15_000, retries = 2 } = init
  const url = `${config.MISSION_CONTROL_URL}${path}`
  let lastErr: unknown

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${config.MISSION_CONTROL_TOKEN}`,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      })
      const text = await res.text()
      let parsed: unknown = text
      try { parsed = text ? JSON.parse(text) : {} } catch { /* deja el texto crudo */ }
      // 5xx es reintentable; 4xx no
      if (res.status >= 500 && attempt < retries) {
        lastErr = new Error(`${path} → ${res.status}`)
        await sleep(150 * (attempt + 1))
        continue
      }
      return { ok: res.ok, status: res.status, body: parsed as T }
    } catch (err) {
      lastErr = err
      if (attempt < retries) {
        await sleep(150 * (attempt + 1))
        continue
      }
    }
  }
  log.error({ err: lastErr, path }, 'mission-control unreachable')
  return { ok: false, status: 0, body: { error: 'mission-control unreachable' } as T }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}
