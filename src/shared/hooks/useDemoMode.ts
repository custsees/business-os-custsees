'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { DEMO_MODE_COOKIE, resolveDemoMode } from '@/lib/demo-mode'

// 1 year — same long-lived convention as the mission-control skin cookie.
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365

function readCookieDemoMode(): boolean {
  const match = document.cookie.split('; ').find((c) => c.startsWith(`${DEMO_MODE_COOKIE}=`))
  return resolveDemoMode(match?.split('=')[1])
}

/**
 * Reads/writes demo mode's cookie (demo-mode epic, PRP 01), modeled on
 * `useMissionControlSkin()`'s no-argument mode — the closest existing
 * precedent for "cookie-backed preference with no server-resolved initial
 * value to thread in." No surface in this app currently resolves demo mode
 * server-side (the epic's interception rule forbids any server code path
 * from ever branching on it), so unlike the skin hook this one has no
 * `initialSkin`-equivalent parameter at all — every caller starts `false`
 * and self-corrects from `document.cookie` in a mount effect, which can
 * show "off" for one frame before correcting. Accepted, matching the skin
 * picker's own documented trade-off for the same class of preference.
 *
 * `setDemo` writes the cookie directly (not HttpOnly — every participating
 * surface's client hook needs to read it) and calls `router.refresh()` so
 * any server-rendered page (Mission Control's shell) picks up the change on
 * next navigation; local state updates immediately so Settings reflects the
 * choice without waiting on the round trip.
 */
export function useDemoMode() {
  const router = useRouter()
  const [demo, setDemoState] = useState(false)

  useEffect(() => {
    setDemoState(readCookieDemoMode())
  }, [])

  const setDemo = useCallback(
    (next: boolean) => {
      document.cookie = `${DEMO_MODE_COOKIE}=${next ? '1' : '0'}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`
      setDemoState(next)
      router.refresh()
    },
    [router],
  )

  return { demo, setDemo }
}
