'use client'

import { useState, useEffect, useCallback } from 'react'
import type { DeckUsage } from '../types'

/** Carga GET /api/deck/usage para una ventana de `days` días. Sin store global — cada vista de Consumo pide la suya. */
export function useDeckUsage(days: number) {
  const [data, setData] = useState<DeckUsage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/deck/usage?days=${days}`, { cache: 'no-store' })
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
