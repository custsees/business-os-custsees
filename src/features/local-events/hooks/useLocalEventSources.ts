'use client'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'

export interface LocalEventSource {
  id: string
  url: string
  label: string | null
  enabled: boolean
  created_at: string
}

async function authedFetch(path: string, init: RequestInit = {}) {
  const supabase = createClient()
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('No session')
  return fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
      ...init.headers,
    },
  })
}

export function useLocalEventSources() {
  const [loading, setLoading] = useState(true)
  const [sources, setSources] = useState<LocalEventSource[]>([])

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authedFetch('/api/local-events/sources')
      if (!res.ok) return
      const data = (await res.json()) as { sources: LocalEventSource[] }
      setSources(data.sources)
    } catch {
      // card just shows an empty list on failure
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const addSource = useCallback(async (url: string, label?: string) => {
    const res = await authedFetch('/api/local-events/sources', {
      method: 'POST',
      body: JSON.stringify({ url, label }),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      throw new Error(body?.error ?? 'No se pudo agregar la fuente')
    }
    await refresh()
  }, [refresh])

  const toggleSource = useCallback(async (id: string, enabled: boolean) => {
    setSources((prev) => prev.map((s) => (s.id === id ? { ...s, enabled } : s)))
    const res = await authedFetch(`/api/local-events/sources/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    })
    if (!res.ok) await refresh()
  }, [refresh])

  const removeSource = useCallback(async (id: string) => {
    setSources((prev) => prev.filter((s) => s.id !== id))
    const res = await authedFetch(`/api/local-events/sources/${id}`, { method: 'DELETE' })
    if (!res.ok) await refresh()
  }, [refresh])

  return { loading, sources, refresh, addSource, toggleSource, removeSource }
}
