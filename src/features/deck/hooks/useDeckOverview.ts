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
  const { demo, resolved: demoResolved } = useDemoMode()
  const locale = useLocale() as Locale
  // Guarda anti-doble-fetch (StrictMode monta dos veces) y anti-spam del re-scan.
  const inFlight = useRef(false)
  // Generación de la petición vigente. Cualquier llamada a `fetchOverview`
  // la incrementa, así que una respuesta que llega DESPUÉS de haber sido
  // superada (por el mock de demo, por un refresh, por un rescan) se
  // descarta en vez de pisar lo que ya está en pantalla.
  const requestId = useRef(0)

  const fetchOverview = useCallback(async (asDemo: boolean) => {
    const id = ++requestId.current
    if (asDemo) {
      setOverview(buildMockOverview(locale))
      setLoading(false)
      setError(null)
      return
    }
    if (inFlight.current) return
    inFlight.current = true
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/deck/overview', { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      // Superada mientras estaba en vuelo — típicamente porque el modo demo
      // se resolvió y ya pintó su mock. Escribirla aquí es justo el bug de
      // "entro al deck en demo y a los dos segundos aparecen los datos
      // reales".
      if (id !== requestId.current) return
      setOverview(data)
    } catch (err) {
      if (id !== requestId.current) return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      inFlight.current = false
      if (id === requestId.current) setLoading(false)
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

  // Espera a que `useDemoMode()` haya LEÍDO la cookie antes del primer
  // fetch. Este efecto solía dispararse con el `false` inicial del hook, y
  // el comentario que había aquí afirmaba que el mock "supersedes" a esa
  // petición — al revés: el mock es síncrono y el fetch real tarda ~1 s, así
  // que el que llegaba último era el real y dejaba datos REALES en una
  // pantalla en modo demo. `demoResolved` elimina la petición inútil, y el
  // guard de `requestId` en `fetchOverview` cubre el resto de carreras
  // (togglear demo en Ajustes con el deck abierto, rescans encadenados).
  useEffect(() => {
    if (!demoResolved) return
    void fetchOverview(demo)
  }, [demo, demoResolved, fetchOverview])

  return { overview, loading, scanning, error, demo, refresh, rescan }
}
