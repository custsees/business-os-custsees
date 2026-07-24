'use client'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { CalendarAccountType } from '@/features/calendar/types'

export interface ConnectionStatus {
  email: string
}

interface StatusResponse {
  personal: ConnectionStatus | null
  business: ConnectionStatus | null
}

export function useGoogleCalendarConnections() {
  const [loading, setLoading] = useState(true)
  const [personal, setPersonal] = useState<ConnectionStatus | null>(null)
  const [business, setBusiness] = useState<ConnectionStatus | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return

      const res = await fetch('/api/calendar/oauth/status', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      if (!res.ok) return
      const data = (await res.json()) as StatusResponse
      setPersonal(data.personal)
      setBusiness(data.business)
    } catch {
      // Status card just shows "not connected" on failure.
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const connect = useCallback((type: CalendarAccountType) => {
    window.location.href = `/api/calendar/oauth/start?type=${type}`
  }, [])

  const disconnect = useCallback(async (type: CalendarAccountType): Promise<boolean> => {
    setLoading(true)
    try {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return false

      const res = await fetch('/api/calendar/oauth/disconnect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ type }),
      })
      await refresh()
      return res.ok
    } finally {
      setLoading(false)
    }
  }, [refresh])

  return { loading, personal, business, refresh, connect, disconnect }
}
