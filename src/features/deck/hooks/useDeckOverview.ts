'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useDeckStore } from '@/shared/stores/deck-store'
import type { DeckInventory } from '../types'

/**
 * Carga (y recarga) el overview del deck. El estado vive en deck-store para
 * que cambiar de vista no refetchee. `rescan()` fuerza el re-escaneo del
 * daemon y luego refresca el overview completo (agregados Supabase incluidos).
 */
export function useDeckOverview() {
  const { overview, loading, scanning, error, demo, setOverview, setLoading, setScanning, setError, setDemo } = useDeckStore()
  // Guarda anti-doble-fetch (StrictMode monta dos veces) y anti-spam del re-scan.
  const inFlight = useRef(false)

  const fetchOverview = useCallback(async (asDemo: boolean) => {
    if (inFlight.current) return
    inFlight.current = true
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/deck/overview${asDemo ? '?mock=1' : ''}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setOverview(await res.json())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
      inFlight.current = false
    }
  }, [setOverview, setLoading, setError])

  const refresh = useCallback(() => fetchOverview(useDeckStore.getState().demo), [fetchOverview])

  const toggleDemo = useCallback(() => {
    const next = !useDeckStore.getState().demo
    setDemo(next)
    void fetchOverview(next)
  }, [setDemo, fetchOverview])

  const rescan = useCallback(async (): Promise<boolean> => {
    if (useDeckStore.getState().scanning) return false
    setScanning(true)
    try {
      if (useDeckStore.getState().demo) {
        // En demo no hay daemon involucrado: solo se recarga el payload mock.
        await fetchOverview(true)
        return true
      }
      const res = await fetch('/api/deck/scan', { method: 'POST' })
      if (!res.ok) return false
      const inventory = (await res.json()) as DeckInventory
      // Refleja el inventario fresco de inmediato…
      const current = useDeckStore.getState().overview
      if (current) setOverview({ ...current, inventory, daemonOffline: false })
      // …y recarga el overview completo (agregados Supabase) detrás.
      await fetchOverview(false)
      return true
    } finally {
      setScanning(false)
    }
  }, [fetchOverview, setOverview, setScanning])

  useEffect(() => {
    if (!useDeckStore.getState().overview) void fetchOverview(useDeckStore.getState().demo)
  }, [fetchOverview])

  return { overview, loading, scanning, error, demo, refresh, rescan, toggleDemo }
}
