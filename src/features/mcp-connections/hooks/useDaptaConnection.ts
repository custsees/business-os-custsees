'use client'

import { useCallback, useEffect, useState } from 'react'

export type DaptaConnectionState = 'pending' | 'connected' | 'failed' | 'expired' | 'revoked'

export interface DaptaConnection {
  id: 'dapta'
  provider: 'dapta'
  state: DaptaConnectionState
  isActive: boolean
  endpointConfigured: boolean
  enabledToolCount: number
  grantedAgentCount: number
  serverVersion: string | null
  lastValidatedAt: string | null
  lastErrorCode: string | null
  /** PRP 05 operations state. */
  consecutiveHealthFailures: number
  lastHealthCheckAt: string | null
  lastHealthOk: boolean | null
  configurationReviewRequired: boolean
  usage: { count: number; limit: number; resetsInMs: number }
}

interface DaptaConnectionResponse {
  configured: boolean
  connection: DaptaConnection | null
}

export type DaptaActionResult = { ok: true } | { ok: false; error: string; retryAfterMs?: number }

/**
 * GET /api/mcp/providers/dapta/connection plus the connect/rotate/disconnect
 * mutations (dapta-mcp-integration PRP 02) — mirrors useComposioConnection's
 * shape but this provider has no OAuth redirect, so connect/rotate resolve
 * synchronously in one request/response instead of a hosted-page round trip.
 */
export function useDaptaConnection() {
  const [connection, setConnection] = useState<DaptaConnection | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)

  const refresh = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(false)
    fetch('/api/mcp/providers/dapta/connection', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() as Promise<DaptaConnectionResponse> : Promise.reject(res)))
      .then((data) => { if (!cancelled) setConnection(data.connection) })
      .catch(() => { if (!cancelled) setError(true) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [version])

  const connect = useCallback(async (apiKey: string): Promise<DaptaActionResult> => {
    const res = await fetch('/api/mcp/providers/dapta/connection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey }),
    })
    const body = await res.json().catch(() => ({})) as { connection?: DaptaConnection; error?: string; retryAfterMs?: number }
    if (!res.ok) return { ok: false, error: body.error ?? 'errorGeneric', retryAfterMs: body.retryAfterMs }
    if (body.connection) setConnection(body.connection)
    return { ok: true }
  }, [])

  const rotate = useCallback(async (apiKey: string): Promise<DaptaActionResult> => {
    const res = await fetch('/api/mcp/providers/dapta/connection/credential', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey }),
    })
    const body = await res.json().catch(() => ({})) as { connection?: DaptaConnection; error?: string; retryAfterMs?: number }
    if (!res.ok) return { ok: false, error: body.error ?? 'errorGeneric', retryAfterMs: body.retryAfterMs }
    if (body.connection) setConnection(body.connection)
    return { ok: true }
  }, [])

  const disconnect = useCallback(async (): Promise<boolean> => {
    const res = await fetch('/api/mcp/providers/dapta/connection', { method: 'DELETE' })
    if (res.ok) setConnection(null)
    return res.ok
  }, [])

  return { connection, loading, error, refresh, connect, rotate, disconnect }
}
