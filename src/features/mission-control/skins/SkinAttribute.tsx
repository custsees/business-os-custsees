'use client'

import { useEffect } from 'react'
import type { MissionControlSkinId } from './registry'

/**
 * Stamps `data-mc-skin` on `<html>` for as long as `/mission-control` is
 * mounted, and clears it on unmount (mission-control-skins epic, PRP 01).
 *
 * This lives in a client component rather than in layout.tsx because the
 * skin is a route-local concern — layout.tsx renders `<html>` for the whole
 * app, above this route, so a mount effect is the only way to reach it from
 * here. Every skin's CSS is written `[data-mc-skin='x'] .mc-…` so it can
 * reach Modal's portalled dialogs (which render on `document.body`, outside
 * this component's own subtree) without leaking onto any other page
 * (hazard 3). Clearing on unmount matters just as much as setting it: left
 * in place after navigating away, it would arm every `.mc-` rule app-wide.
 */
export function SkinAttribute({ skin }: { skin: MissionControlSkinId }) {
  useEffect(() => {
    document.documentElement.dataset.mcSkin = skin
    return () => {
      delete document.documentElement.dataset.mcSkin
    }
  }, [skin])

  return null
}
