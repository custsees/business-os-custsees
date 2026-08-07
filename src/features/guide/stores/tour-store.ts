'use client'

import { create } from 'zustand'
import type { TourId, TourStep } from '../types/tour'

const STORAGE_KEY = 'mc_activeTour'

interface PersistedTour {
  activeTour: TourId
  stepIndex: number
}

/** Exported so TourHost can restore a paused tour from an effect after
 * mount — NOT read at module scope. Reading sessionStorage at import time
 * would make the store's initial state differ between the server (always
 * null) and the client's first render (possibly restored), which is a
 * hydration mismatch. Deferring the read to a post-mount effect keeps the
 * first client render identical to SSR. */
export function readPersistedTour(): PersistedTour | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedTour>
    if (typeof parsed.activeTour === 'string' && typeof parsed.stepIndex === 'number') {
      return { activeTour: parsed.activeTour as TourId, stepIndex: parsed.stepIndex }
    }
    return null
  } catch {
    // Safari private mode throws on sessionStorage access — same idiom as useAskAgent.ts.
    return null
  }
}

function writePersistedTour(state: PersistedTour | null): void {
  try {
    if (state) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    else sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    /* Safari private mode */
  }
}

interface TourState {
  activeTour: TourId | null
  stepIndex: number
  /** Steps already filtered by requiresModule/requiresRole, so the progress rail shows honest numbers. */
  visibleSteps: TourStep[]
  start: (id: TourId, steps: TourStep[]) => void
  /** Restores a tour whose {activeTour, stepIndex} survived a reload via
   * sessionStorage — `steps` is recomputed fresh (gating may have changed
   * since the tour was paused), and stepIndex is clamped in case it did. */
  resume: (id: TourId, stepIndex: number, steps: TourStep[]) => void
  next: () => void
  back: () => void
  stop: (reason: 'completed' | 'dismissed') => void
}

/** State lives outside the React tree (zustand) because a tour step can
 * change routes, which unmounts everything below <main> — component-local
 * state would reset mid-tour. `sessionStorage`, not `localStorage`: an
 * in-flight tour should not resurrect in a new tab a week later. */
export const useTourStore = create<TourState>((set, get) => ({
  activeTour: null,
  stepIndex: 0,
  visibleSteps: [],

  start: (id, steps) => {
    set({ activeTour: id, stepIndex: 0, visibleSteps: steps })
    writePersistedTour({ activeTour: id, stepIndex: 0 })
  },

  resume: (id, stepIndex, steps) => {
    const clamped = steps.length === 0 ? 0 : Math.min(Math.max(stepIndex, 0), steps.length - 1)
    set({ activeTour: id, stepIndex: clamped, visibleSteps: steps })
    writePersistedTour({ activeTour: id, stepIndex: clamped })
  },

  next: () => {
    const { activeTour, stepIndex, visibleSteps } = get()
    if (!activeTour || visibleSteps.length === 0) return
    const nextIndex = Math.min(stepIndex + 1, visibleSteps.length - 1)
    set({ stepIndex: nextIndex })
    writePersistedTour({ activeTour, stepIndex: nextIndex })
  },

  back: () => {
    const { activeTour, stepIndex } = get()
    if (!activeTour || stepIndex === 0) return
    const prevIndex = stepIndex - 1
    set({ stepIndex: prevIndex })
    writePersistedTour({ activeTour, stepIndex: prevIndex })
  },

  stop: () => {
    set({ activeTour: null, stepIndex: 0, visibleSteps: [] })
    writePersistedTour(null)
  },
}))
