import { PRIMARY_CAPABILITIES_TABS, type CapabilitiesTabId } from '../types'

export type HarnessStop = (typeof PRIMARY_CAPABILITIES_TABS)[number]
export type HarnessJourneyPhase = 'intro' | 'resting'

export const HARNESS_INTRO_STORAGE_KEY = 'mc_capabilitiesHarnessIntroSeen'

export interface HarnessSessionStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function isHarnessStop(tab: CapabilitiesTabId): tab is HarnessStop {
  return (PRIMARY_CAPABILITIES_TABS as readonly string[]).includes(tab)
}

export function selectedHarnessStop(tab: CapabilitiesTabId, fallback: HarnessStop = 'automations'): HarnessStop {
  return isHarnessStop(tab) ? tab : fallback
}

export function shouldPlayHarnessIntro({ reducedMotion, introSeen }: { reducedMotion: boolean; introSeen: boolean }): boolean {
  return !reducedMotion && !introSeen
}

export function readHarnessIntroSeen(storage: HarnessSessionStorage | null | undefined): boolean {
  try {
    return storage?.getItem(HARNESS_INTRO_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function markHarnessIntroSeen(storage: HarnessSessionStorage | null | undefined): void {
  try {
    storage?.setItem(HARNESS_INTRO_STORAGE_KEY, '1')
  } catch {
    // Private browsing or an exhausted storage quota must never block navigation.
  }
}
