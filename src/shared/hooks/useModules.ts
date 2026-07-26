'use client'

import { useCallback, useEffect, useState } from 'react'
import type { ModuleId, ModuleState } from '@/lib/modules'

/**
 * Which modules this installation runs (family-finance epic, PRP 01).
 * Reads GET /api/modules — an API route rather than a direct supabase query
 * because installation_modules is service-role only (and the desktop build
 * has no browser session at all).
 */
export function useModules() {
  const [modules, setModules] = useState<ModuleState[] | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/modules')
      if (!res.ok) {
        setModules(null)
        return
      }
      const data = await res.json() as { modules?: ModuleState[] }
      setModules(data.modules ?? null)
    } catch {
      setModules(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  /**
   * Defaults to ENABLED while loading or on failure. The overwhelmingly common
   * case is every module on, so optimistic-visible avoids a nav flicker on
   * every page load; a disabled module is still enforced server-side (the
   * route redirects and the API 404s), so this can't leak access.
   */
  const isEnabled = useCallback(
    (moduleId: ModuleId): boolean => {
      if (!modules) return true
      const found = modules.find((m) => m.moduleId === moduleId)
      return found ? found.enabled : true
    },
    [modules],
  )

  const moduleState = useCallback(
    (moduleId: ModuleId): ModuleState | null => modules?.find((m) => m.moduleId === moduleId) ?? null,
    [modules],
  )

  return { modules, loading, isEnabled, moduleState, refresh }
}
