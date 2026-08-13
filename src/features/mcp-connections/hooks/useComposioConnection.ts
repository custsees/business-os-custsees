'use client'

import { useCallback, useState } from 'react'
import { isDesktopRuntime } from '@/lib/local-first/runtime'
import type { SafeComposioConnection } from '../types'

interface ConnectResult {
  ok: boolean
  redirectUrl?: string
  error?: string
}

interface StatusResult {
  state: 'pending' | 'connected' | 'failed' | 'expired' | 'revoked'
  isActive: boolean
}

export interface SaveActionsPayload {
  allowedTools: string[]
  agentIds: string[]
  mutatingAcknowledged: boolean
  memberExposureAcknowledged: boolean
  definitionVersion: number
}

export type SaveActionsResult =
  | { ok: true; connection: SafeComposioConnection }
  | { ok: false; error: string }

/**
 * Connect/disconnect/poll for the hosted connect flow (PRP 03). Desktop
 * (decision 14): the Tauri build has no browser session, so `connect()`
 * hands the redirect URL to the OS browser via `@tauri-apps/plugin-opener`
 * instead of navigating the app's own webview — the OAuth dance always
 * happens in a real browser either way, this just decides which one.
 */
export function useComposioConnection() {
  const [pending, setPending] = useState(false)

  const connect = useCallback(async (slug: string, displayName: string): Promise<ConnectResult> => {
    setPending(true)
    try {
      const res = await fetch('/api/composio/connections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toolkitSlug: slug, displayName }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.redirectUrl) {
        return { ok: false, error: (data?.error as string | undefined) ?? 'generic' }
      }

      if (isDesktopRuntime()) {
        const { openUrl } = await import('@tauri-apps/plugin-opener')
        await openUrl(data.redirectUrl as string)
      } else {
        window.location.href = data.redirectUrl as string
      }
      return { ok: true, redirectUrl: data.redirectUrl as string }
    } catch {
      return { ok: false, error: 'generic' }
    } finally {
      setPending(false)
    }
  }, [])

  const disconnect = useCallback(async (slug: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/composio/connections/${encodeURIComponent(slug)}`, { method: 'DELETE' })
      return res.ok
    } catch {
      return false
    }
  }, [])

  /** Bounded poll (default ~10x2s) — no unbounded interval, per the autonomy-map-hardening lesson this epic's own PRP cites. Resolves 'connected' early, otherwise 'timeout' once attempts run out. */
  const pollStatus = useCallback(async (slug: string, options?: { maxAttempts?: number; intervalMs?: number }): Promise<'connected' | 'timeout'> => {
    const maxAttempts = options?.maxAttempts ?? 10
    const intervalMs = options?.intervalMs ?? 2000
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, intervalMs))
      try {
        const res = await fetch(`/api/composio/connections/${encodeURIComponent(slug)}/status`, { cache: 'no-store' })
        if (res.ok) {
          const data = await res.json() as StatusResult
          if (data.state === 'connected') return 'connected'
        }
      } catch {
        // keep polling — a transient fetch failure isn't a terminal state
      }
    }
    return 'timeout'
  }, [])

  /** The action modal's Save — PUT .../actions (PRP 04). Returns the fresh SafeComposioConnection on success so the modal never needs a second round-trip to reflect its own write. */
  const saveActions = useCallback(async (slug: string, payload: SaveActionsPayload): Promise<SaveActionsResult> => {
    try {
      const res = await fetch(`/api/composio/connections/${encodeURIComponent(slug)}/actions`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.connection) {
        return { ok: false, error: (data?.error as string | undefined) ?? 'generic' }
      }
      return { ok: true, connection: data.connection as SafeComposioConnection }
    } catch {
      return { ok: false, error: 'generic' }
    }
  }, [])

  return { pending, connect, disconnect, pollStatus, saveActions }
}
