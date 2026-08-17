// No concrete shell is exported here — `page.tsx` resolves one of the skin
// trees under `skins/` itself (mission-control-skins epic, PRP 01). This
// barrel exports the shared skin registry so every consumer (the route, the
// Settings picker, the on-page switcher) has one import path.
export {
  MISSION_CONTROL_SKINS,
  DEFAULT_MISSION_CONTROL_SKIN,
  MC_SKIN_COOKIE,
  isMissionControlSkinId,
  resolveMissionControlSkin,
} from './skins/registry'
export type { MissionControlSkinId } from './skins/registry'
