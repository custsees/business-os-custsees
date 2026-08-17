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
 *
 * `resolved` distinguishes "demo is off" from "we have not read the cookie
 * yet", which the boolean alone cannot express. Any surface that kicks off a
 * NETWORK fetch based on `demo` must wait for it: firing on the initial
 * `false` starts a real request that keeps running after the cookie lands,
 * and whose late response then overwrites the demo data already on screen.
 * That is not hypothetical — it is exactly what made `/deck` show demo
 * counts and then flip to the real installation's a second later. Surfaces
 * that only *render* differently (no fetch) can keep ignoring it.
 */
export function useDemoMode() {
  const router = useRouter()
  // One state object, not two: `demo` and `resolved` must land in the SAME
  // commit, or a consumer gating a fetch on `resolved` could still observe
  // `resolved: true` next to a stale `demo: false` for one render.
  const [state, setState] = useState<{ demo: boolean; resolved: boolean }>({ demo: false, resolved: false })

  useEffect(() => {
    setState({ demo: readCookieDemoMode(), resolved: true })
  }, [])

  const setDemo = useCallback(
    (next: boolean) => {
      document.cookie = `${DEMO_MODE_COOKIE}=${next ? '1' : '0'}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`
      setState({ demo: next, resolved: true })
      router.refresh()
    },
    [router],
  )

  return { demo: state.demo, resolved: state.resolved, setDemo }
}
