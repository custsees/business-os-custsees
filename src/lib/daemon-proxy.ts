import { NextResponse } from 'next/server'

const CLAUDECLAW_URL = process.env.CLAUDECLAW_URL ?? 'http://localhost:3099'
const CLAUDECLAW_TOKEN = process.env.OPENCLAW_GATEWAY_TOKEN ?? ''

async function readUpstreamJson(res: Response) {
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    return { error: text.slice(0, 500) }
  }
}

function connectionErrorPayload(err: unknown) {
  const error = err instanceof Error ? err : new Error(String(err))
  const cause = error.cause as { code?: string } | undefined
  const code = cause?.code

  return {
    error: 'ClaudeClaw unreachable',
    offline: true,
    configuredUrl: CLAUDECLAW_URL,
    offlineReason:
      code === 'ECONNREFUSED'
        ? 'connection_refused'
        : error.name === 'TimeoutError'
          ? 'timeout'
          : 'unreachable',
    detail: code ?? error.message,
  }
}

/**
 * Proxies a mutation (or any) request to the daemon. Generalized from what was
 * cron-daemon-proxy.ts's forwardCronMutation — nothing about the body was
 * cron-specific despite the name (same move as role-auth.ts's generalization
 * of isCronOwnerOrAdmin). cron-daemon-proxy.ts re-exports this under its old
 * name so the existing cron mutation routes need no changes.
 */
export async function forwardToDaemon(
  path: string,
  init: { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown },
): Promise<NextResponse> {
  if (!CLAUDECLAW_TOKEN) {
    return NextResponse.json(
      {
        error: 'OPENCLAW_GATEWAY_TOKEN is not set',
        offline: true,
        configuredUrl: CLAUDECLAW_URL,
        offlineReason: 'missing_token',
      },
      { status: 503 },
    )
  }

  try {
    const res = await fetch(`${CLAUDECLAW_URL}${path}`, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${CLAUDECLAW_TOKEN}`,
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(10_000),
    })
    const data = await readUpstreamJson(res)
    return NextResponse.json(data, { status: res.status })
  } catch (err) {
    return NextResponse.json(connectionErrorPayload(err), { status: 503 })
  }
}
