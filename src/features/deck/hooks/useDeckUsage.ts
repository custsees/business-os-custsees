'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useDemoMode } from '@/shared/hooks/useDemoMode'
import { buildMockUsage } from '../lib/mock'
import type { DeckUsage } from '../types'

/** Carga GET /api/deck/usage para una ventana de `days` días. Sin store global — cada vista de Consumo pide la suya.
 *
 * En modo demo resuelve desde `buildMockUsage()` en el navegador y NO toca la
 * red, igual que `useDeckOverview`. Este hook no tenía rama de demo: con el
 * modo demo encendido, la tira de consumo del Home y la vista de Consumo
 * seguían mostrando el cupo y los dólares REALES de la instalación.
 *
 * Espera a `resolved` antes del primer fetch y descarta cualquier respuesta
 * superada (`requestId`) — sin eso, la petición que sale con el `demo: false`
 * inicial aterriza un segundo después encima del mock ya pintado, que es
 * exactamente el bug de "entro al deck en demo y aparecen los datos reales".
 */
export function useDeckUsage(days: number) {
  const { demo, resolved: demoResolved } = useDemoMode()
  const [data, setData] = useState<DeckUsage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const requestId = useRef(0)

  const load = useCallback(async () => {
    const id = ++requestId.current
    if (demo) {
      setData(buildMockUsage(days))
      setError(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/deck/usage?days=${days}`, { cache: 'no-store' })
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
