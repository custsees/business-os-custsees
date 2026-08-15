'use client'

import { useCallback, useState } from 'react'
import { useRouter } from 'next/navigation'
import { MC_SKIN_COOKIE, type MissionControlSkinId } from '../skins/registry'

// 1 year — long-lived like theme/palette's effectively-permanent localStorage.
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365

/**
 * Reads/writes the `/mission-control` skin (mission-control-skins epic,
 * PRP 01). `initialSkin` is prop-threaded from the server — `page.tsx`
 * already resolved the cookie server-side — rather than re-read here, so
 * there's exactly one source of truth for which tree is actually rendered.
 *
 * `setSkin` writes the cookie directly (not HttpOnly — it must be
 * client-writable) and calls `router.refresh()` so the server re-resolves
 * and renders the newly selected tree. Local state updates immediately so
 * the calling UI (an on-page switcher) reflects the choice without waiting
 * on the round trip.
 */
export function useMissionControlSkin(initialSkin: MissionControlSkinId) {
  const router = useRouter()
  const [skin, setSkinState] = useState(initialSkin)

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
