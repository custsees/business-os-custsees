'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useLocale } from 'next-intl'
import { useDeckStore } from '@/shared/stores/deck-store'
import { useDemoMode } from '@/shared/hooks/useDemoMode'
import { buildMockOverview } from '../lib/mock'
import type { DeckInventory } from '../types'
import type { Locale } from '@/i18n/config'

/**
 * Carga (y recarga) el overview del deck. El estado vive en deck-store para
 * que cambiar de vista no refetchee. `rescan()` fuerza el re-escaneo del
 * daemon y luego refresca el overview completo (agregados Supabase incluidos).
 *
 * Demo mode (demo-mode epic, PRP 03): `buildMockOverview()` is built HERE,
 * client-side, from the shared `useDemoMode()` cookie — `/api/deck/overview`
 * lost its `?mock=1` branch entirely (the epic's central rule: demo data is
 * constructed in the browser, never on the server). Whenever `demo` is on,
 * every load/refresh/rescan resolves synchronously from the mock instead of
 * touching the network — no toggle lives here anymore either (epic decision
 * 4: Settings is the only control); `demo` is read-only from this hook's
 * point of view.
 */
export function useDeckOverview() {
  const { overview, loading, scanning, error, setOverview, setLoading, setScanning, setError } = useDeckStore()
  const { demo } = useDemoMode()
  const locale = useLocale() as Locale
  // Guarda anti-doble-fetch (StrictMode monta dos veces) y anti-spam del re-scan.
  const inFlight = useRef(false)

  const fetchOverview = useCallback(async (asDemo: boolean) => {
    if (asDemo) {
      setOverview(buildMockOverview(locale))
      return
    }
    if (inFlight.current) return
    inFlight.current = true
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/deck/overview', { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setOverview(await res.json())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
      inFlight.current = false
    }
  }, [setOverview, setLoading, setError, locale])

  const refresh = useCallback(() => fetchOverview(demo), [fetchOverview, demo])

  const rescan = useCallback(async (): Promise<boolean> => {
    if (useDeckStore.getState().scanning) return false
    setScanning(true)
    try {
      if (demo) {
        // En demo no hay daemon involucrado: solo se regenera el mock.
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
  }, [fetchOverview, setOverview, setScanning, demo])

  // Refetches whenever `demo` changes value — including the correction
  // `useDemoMode()`'s own mount effect makes a moment after mount (see its
  // doc comment: it can read `false` for one frame before the real cookie
  // value lands). Accepted here for the same reason it's accepted there:
  // worst case is one wasted real fetch immediately superseded by the mock,
  // never stale or incorrect content left on screen.
  useEffect(() => {
    void fetchOverview(demo)
  }, [demo, fetchOverview])

  return { overview, loading, scanning, error, demo, refresh, rescan }
}
