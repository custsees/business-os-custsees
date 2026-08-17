'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { MC_SKIN_COOKIE, DEFAULT_MISSION_CONTROL_SKIN, resolveMissionControlSkin, type MissionControlSkinId } from '../skins/registry'

// 1 year — long-lived like theme/palette's effectively-permanent localStorage.
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365

function readCookieSkin(): MissionControlSkinId {
  const match = document.cookie.split('; ').find((c) => c.startsWith(`${MC_SKIN_COOKIE}=`))
  return resolveMissionControlSkin(match?.split('=')[1])
}

/**
 * Reads/writes the `/mission-control` skin (mission-control-skins epic,
 * PRP 01–02). Two call sites, two different starting points:
 *
 * - **On `/mission-control` itself**, `page.tsx` already resolved the
 *   cookie server-side and threads it down as `initialSkin` — pass it, and
 *   this hook trusts it outright with no client-side re-read. One source
 *   of truth for which tree is actually rendered.
 * - **Everywhere else** (e.g. Settings' `MissionControlSkinToggle`), there
 *   is no server-resolved value to thread — call with no argument. State
 *   starts at `DEFAULT_MISSION_CONTROL_SKIN` (matching what a fresh SSR
 *   render would show) and corrects itself from `document.cookie` in a
 *   mount effect, the same read-after-mount pattern
 *   `theme-context.tsx`'s `ThemeProvider` already uses for theme/palette.
 *   This can show the default selected for one frame before correcting —
 *   accepted, matching the existing pickers' behavior, rather than adding
 *   a bespoke hydration-flag guard this codebase doesn't use elsewhere for
 *   the same class of preference.
 *
 * `setSkin` writes the cookie directly (not HttpOnly — it must be
 * client-writable) and calls `router.refresh()` so `/mission-control`
 * re-resolves and renders the newly selected tree next time it's visited;
 * local state updates immediately so the calling UI reflects the choice
 * without waiting on the round trip.
 */
export function useMissionControlSkin(initialSkin?: MissionControlSkinId) {
  const router = useRouter()
  const [skin, setSkinState] = useState<MissionControlSkinId>(initialSkin ?? DEFAULT_MISSION_CONTROL_SKIN)

  useEffect(() => {
    if (initialSkin !== undefined) return
    setSkinState(readCookieSkin())
  }, [initialSkin])

  const setSkin = useCallback(
    (next: MissionControlSkinId) => {
      document.cookie = `${MC_SKIN_COOKIE}=${next}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`
      setSkinState(next)
      router.refresh()
    },
    [router],
  )

  return { skin, setSkin }
}
