'use client'

import { create } from 'zustand'
import { stepPasses, type TourContext } from '../lib/step-gating'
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
  /**
   * Full, author-order step list for the active tour — NOT pre-filtered.
   * `stepIndex` is an index into THIS array, not into whatever subset
   * happens to be visible right now (PRP 03: a precondition like
   * `job-has-open-work` only becomes knowable mid-tour, once BoardView
   * mounts and reports it — filtering once at launch would keep BOTH fork
   * steps in a stale snapshot, never just the one that's actually true).
   */
  rawSteps: TourStep[]
  stepIndex: number
  /** Journey 1's fork input, reported by BoardView (the only place that
   * knows it) via setJobHasOpenWork — see step-gating.ts's TourContext. */
  jobHasOpenWork: boolean | null
  setJobHasOpenWork: (value: boolean | null) => void
  /** `steps` must already have been checked non-empty against `ctx` by the
   * caller (useStartTour) — starting lands on the first step that passes
   * live gating, not necessarily index 0. */
  start: (id: TourId, steps: TourStep[], ctx: TourContext) => void
  /** Restores a tour whose {activeTour, stepIndex} survived a reload via
   * sessionStorage. `steps` is the fresh raw list (module/role gating and
   * jobHasOpenWork may have changed while paused). */
  resume: (id: TourId, stepIndex: number, steps: TourStep[]) => void
  /** Walks forward from the current position to the next step that passes
   * `ctx` live — not a blind +1. No-ops at the end (the host guards the
   * "Finish" action separately once isLast). */
  next: (ctx: TourContext) => void
  back: (ctx: TourContext) => void
  stop: (reason: 'completed' | 'dismissed') => void
}

/** State lives outside the React tree (zustand) because a tour step can
 * change routes, which unmounts everything below <main> — component-local
 * state would reset mid-tour. `sessionStorage`, not `localStorage`: an
 * in-flight tour should not resurrect in a new tab a week later. */
export const useTourStore = create<TourState>((set, get) => ({
  activeTour: null,
  rawSteps: [],
  stepIndex: 0,
  jobHasOpenWork: null,

  setJobHasOpenWork: (value) => set({ jobHasOpenWork: value }),

  start: (id, steps, ctx) => {
    const firstIndex = steps.findIndex((s) => stepPasses(s, ctx))
    const index = firstIndex === -1 ? 0 : firstIndex
    set({ activeTour: id, rawSteps: steps, stepIndex: index })
    writePersistedTour({ activeTour: id, stepIndex: index })
  },

  resume: (id, stepIndex, steps) => {
    const clamped = steps.length === 0 ? 0 : Math.min(Math.max(stepIndex, 0), steps.length - 1)
    set({ activeTour: id, rawSteps: steps, stepIndex: clamped })
    writePersistedTour({ activeTour: id, stepIndex: clamped })
  },

  next: (ctx) => {
    const { activeTour, rawSteps, stepIndex } = get()
    if (!activeTour) return
    for (let i = stepIndex + 1; i < rawSteps.length; i++) {
      if (stepPasses(rawSteps[i], ctx)) {
        set({ stepIndex: i })
        writePersistedTour({ activeTour, stepIndex: i })
        return
      }
    }
  },

  back: (ctx) => {
    const { activeTour, rawSteps, stepIndex } = get()
    if (!activeTour) return
    for (let i = stepIndex - 1; i >= 0; i--) {
      if (stepPasses(rawSteps[i], ctx)) {
        set({ stepIndex: i })
        writePersistedTour({ activeTour, stepIndex: i })
        return
      }
    }
  },

  stop: () => {
    set({ activeTour: null, rawSteps: [], stepIndex: 0 })
    writePersistedTour(null)
  },
}))
