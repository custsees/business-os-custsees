/**
 * The skin axis for `/mission-control` (mission-control-skins epic, PRP 01).
 *
 * Deliberately a COOKIE, not localStorage like theme/palette
 * (theme-context.tsx). A skin selects which React tree the server renders —
 * localStorage can only be read client-side, so the server would render the
 * default tree and the client would swap to a different one: a hydration
 * mismatch, or a flash if gated behind a hasHydrated flag. The cookie is
 * read server-side in page.tsx, which is already a server component, so the
 * right tree renders on first paint with no mismatch and no blocking script.
 */
export type MissionControlSkinId = 'paper' | 'widgets' | 'hud'

export const MISSION_CONTROL_SKINS: readonly MissionControlSkinId[] = ['paper', 'widgets', 'hud']

/** 'paper' per epic decision 3 — the only one of the three that answers the
 * original brief's art direction, and the most distinctive. Flipped here in
 * PRP 04, deliberately last, so every earlier PRP left the page looking
 * like it did before this epic (see PRP 04's own hazard 10: this is the
 * one user-visible behavior change in this PRP, not a footnote). */
export const DEFAULT_MISSION_CONTROL_SKIN: MissionControlSkinId = 'paper'

export const MC_SKIN_COOKIE = 'business-os-mc-skin'

export function isMissionControlSkinId(value: string | undefined | null): value is MissionControlSkinId {
  return value === 'paper' || value === 'widgets' || value === 'hud'
}

/** Resolves a raw cookie value to a real skin id, falling back to the
 * default for anything unrecognized — including an id that's declared here
 * but doesn't have a tree built yet (PRP 01 declares all three; only 'hud'
 * has a tree until PRP 02/03 land). */
export function resolveMissionControlSkin(rawCookieValue: string | undefined | null): MissionControlSkinId {
  return isMissionControlSkinId(rawCookieValue) ? rawCookieValue : DEFAULT_MISSION_CONTROL_SKIN
}
