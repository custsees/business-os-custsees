'use client'

import { useCallback, useEffect, useState } from 'react'
import type { DeckMcpRunsResponse } from '@/app/api/deck/mcp-runs/route'

/** Carga GET /api/deck/mcp-runs para una ventana de `days` días — remote MCP call counts (dapta-mcp-integration PRP 05). Mismo patrón que useDeckUsage: sin store global, cada vista pide la suya. */
export function useDeckMcpRuns(days: number) {
  const [data, setData] = useState<DeckMcpRunsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/deck/mcp-runs?days=${days}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setData(await res.json())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [days])

  useEffect(() => {
    void load()
  }, [load])

  return { data, loading, error, refresh: load }
}
