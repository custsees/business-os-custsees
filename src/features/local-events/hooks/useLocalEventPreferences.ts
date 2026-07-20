'use client'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'

export interface LocalEventPreferences {
  location: string
  interests: string[]
  kidAges: number[]
  notes: string
}

const EMPTY: LocalEventPreferences = { location: '', interests: [], kidAges: [], notes: '' }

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

export function useLocalEventPreferences() {
  const [loading, setLoading] = useState(true)
  const [preferences, setPreferences] = useState<LocalEventPreferences>(EMPTY)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authedFetch('/api/local-events/preferences')
      if (!res.ok) return
      const data = (await res.json()) as { preferences: LocalEventPreferences }
      setPreferences(data.preferences)
    } catch {
      // card just shows empty defaults on failure
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const save = useCallback(async (next: LocalEventPreferences) => {
    const res = await authedFetch('/api/local-events/preferences', {
      method: 'PUT',
      body: JSON.stringify(next),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      throw new Error(body?.error ?? 'No se pudieron guardar las preferencias')
    }
    const data = (await res.json()) as { preferences: LocalEventPreferences }
    setPreferences(data.preferences)
  }, [])

  return { loading, preferences, refresh, save }
}
