import { cookies } from 'next/headers'
import dynamic from 'next/dynamic'
import {
  DEFAULT_MISSION_CONTROL_SKIN,
  MC_SKIN_COOKIE,
  resolveMissionControlSkin,
  type MissionControlSkinId,
} from '@/features/mission-control'
import { SkinAttribute } from '@/features/mission-control/skins/SkinAttribute'

// Mission Control (mission-control epic) — a personal-workday dashboard over
// fixture data. Role gate lives centrally in RouteGuard (src/lib/permissions.ts),
// same as /deck — no per-page check needed here.
export const metadata = { title: 'Mission Control' }

// Each entry is `next/dynamic`-imported so an unselected skin's JS (and the
// CSS its tree imports) never ships to the browser (mission-control-skins
// epic, PRP 01, hazard 5). No `ssr: false` — that option throws when used
// from a Server Component; the default already SSRs while still splitting
// each skin into its own chunk.
const HudShell = dynamic(() => import('@/features/mission-control/skins/hud').then((m) => m.MissionControlShell))
const PaperShell = dynamic(() => import('@/features/mission-control/skins/paper').then((m) => m.MissionControlShell))
const WidgetsShell = dynamic(() => import('@/features/mission-control/skins/widgets').then((m) => m.MissionControlShell))

/**
 * Only skins with a built tree get an entry here. A cookie naming a skin
 * that's declared in the registry but not built yet (or an unrecognized
 * value, already normalized by `resolveMissionControlSkin`) falls back to
 * `DEFAULT_MISSION_CONTROL_SKIN` below — extend this map, not the fallback,
 * when a new skin's tree lands.
 */
const SKIN_SHELLS: Partial<Record<MissionControlSkinId, typeof HudShell>> = {
  hud: HudShell,
  paper: PaperShell,
  widgets: WidgetsShell,
}

export default async function MissionControlPage() {
  const cookieStore = await cookies()
  const requestedSkin = resolveMissionControlSkin(cookieStore.get(MC_SKIN_COOKIE)?.value)

  // The skin actually rendered may differ from what was requested if the
  // requested one has no tree yet — `data-mc-skin` below must match what's
  // rendered, not what was asked for, or a future skin's scoped CSS would
  // apply to a tree it was never built for.
  const renderedSkin: MissionControlSkinId =
    requestedSkin in SKIN_SHELLS ? requestedSkin : DEFAULT_MISSION_CONTROL_SKIN
  // Falls further back to HudShell directly on the unlikely chance the
  // default itself has no entry yet (only possible mid-PRP-04, if the
  // default flip landed in a commit before HUD's own restyle did).
  const Shell = SKIN_SHELLS[renderedSkin] ?? HudShell

  return (
    <>
      <SkinAttribute skin={renderedSkin} />
      <Shell skin={renderedSkin} />
    </>
  )
}
