'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useDemoMode } from '@/shared/hooks/useDemoMode'
import { buildMockMcpRuns } from '../lib/mock'
import type { DeckMcpRunsResponse } from '@/app/api/deck/mcp-runs/route'

/** Carga GET /api/deck/mcp-runs para una ventana de `days` días — remote MCP call counts (dapta-mcp-integration PRP 05). Mismo patrón que useDeckUsage: sin store global, cada vista pide la suya.
 *
 * En modo demo resuelve desde `buildMockMcpRuns()` sin tocar la red. Igual
 * que `useDeckUsage`, este hook no tenía rama de demo: la vista de Consumo
 * seguía mostrando el historial REAL de llamadas MCP remotas — nombres de
 * conexión, herramientas y agentes de la instalación de verdad — con el modo
 * demo encendido. Espera a `resolved` y descarta respuestas superadas por
 * las mismas razones documentadas allí.
 */
export function useDeckMcpRuns(days: number) {
  const { demo, resolved: demoResolved } = useDemoMode()
  const [data, setData] = useState<DeckMcpRunsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const requestId = useRef(0)

  const load = useCallback(async () => {
    const id = ++requestId.current
    if (demo) {
      setData(buildMockMcpRuns(days))
      setError(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/deck/mcp-runs?days=${days}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const payload = await res.json()
      if (id !== requestId.current) return
      setData(payload)
    } catch (err) {
      if (id !== requestId.current) return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [days, demo])

  useEffect(() => {
    if (!demoResolved) return
    void load()
  }, [load, demoResolved])

  return { data, loading, error, refresh: load }
}
