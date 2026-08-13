'use client'

import { useCallback, useEffect, useState } from 'react'
import type { ComposioCatalogResponse } from '../types'

interface UseComposioCatalogResult {
  configured: boolean
  toolkits: ComposioCatalogResponse['toolkits']
  categories: string[]
  loading: boolean
  error: boolean
  refresh: () => void
}

/**
 * Fetches GET /api/composio/toolkits. `refresh` matters beyond the initial
 * load: PRP 03's connect-flow return round-trip calls it so the grid picks
 * up a newly-connected app's state without a full page reload.
 */
export function useComposioCatalog(): UseComposioCatalogResult {
  const [configured, setConfigured] = useState(false)
  const [toolkits, setToolkits] = useState<ComposioCatalogResponse['toolkits']>([])
  const [categories, setCategories] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)

  const refresh = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(false)
    fetch('/api/composio/toolkits', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() as Promise<ComposioCatalogResponse> : Promise.reject(res)))
      .then((data) => {
        if (cancelled) return
        setConfigured(data.configured)
        setToolkits(data.toolkits ?? [])
        setCategories(data.categories ?? [])
      })
      .catch(() => { if (!cancelled) setError(true) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [version])

  return { configured, toolkits, categories, loading, error, refresh }
}
