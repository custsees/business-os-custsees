'use client'

import { useCallback, useEffect, useState } from 'react'
import type { ModuleId, ModuleState } from '@/lib/modules'

export interface ModulePatch {
  enabled?: boolean
  mode?: string | null
  settings?: Record<string, unknown>
}

/**
 * Owner-side read/write of installation_modules (family-finance epic, PRP 01).
 * Separate from the app-wide `useModules` (which any role reads to hide nav):
 * this one talks to the owner-gated settings route and surfaces errors so the
 * UI can show them, rather than silently degrading to "enabled".
 */
export function useInstallationModules() {
  const [modules, setModules] = useState<ModuleState[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/settings/modules')
      if (!res.ok) {
        const body = await res.json().catch(() => null) as { error?: string } | null
        throw new Error(body?.error ?? `Request failed (${res.status})`)
      }
      const data = await res.json() as { modules: ModuleState[] }
      setModules(data.modules)
      setError(null)
    } catch (err) {
      // Surfaced, not swallowed: an empty list and a failed fetch must not
      // look the same to the owner.
      setError(err instanceof Error ? err.message : 'Failed to load modules')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  const update = useCallback(async (moduleId: ModuleId, patch: ModulePatch): Promise<ModuleState> => {
    const res = await fetch('/api/settings/modules', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ moduleId, ...patch }),
    })
    const body = await res.json().catch(() => null) as { module?: ModuleState; error?: string } | null
    if (!res.ok || !body?.module) {
      throw new Error(body?.error ?? `Request failed (${res.status})`)
    }
    setModules((prev) => prev.map((m) => (m.moduleId === moduleId ? body.module! : m)))
    return body.module
  }, [])

  return { modules, loading, error, refresh, update }
}
