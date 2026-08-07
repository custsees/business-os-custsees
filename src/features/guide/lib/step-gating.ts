import type { ModuleId } from '@/lib/modules'
import type { UserRole } from '@/types/database'
import type { TourDef, TourStep } from '../types/tour'

export interface TourContext {
  moduleEnabled: (moduleId: ModuleId) => boolean
  /** null = no session (e.g. a desktop build with nobody signed in) — role-gated steps drop, never throw. */
  role: UserRole | null
  /** Journey 1's fork: does the tour's spotlit job already have open tasks?
   * null = not known yet (BoardView hasn't mounted/reported this tour run) —
   * an unknown condition must not silently gut a journey, so it keeps the step. */
  jobHasOpenWork: boolean | null
}

/**
 * Whether ONE step should render, evaluated against the CURRENT live
 * context. Deliberately re-evaluated on every navigation (not baked into a
 * fixed array once at launch) — `jobHasOpenWork` is only knowable once the
 * board has actually mounted, which happens mid-tour, after the step this
 * precondition gates was already authored. See tour-store.ts's next()/back().
 */
export function stepPasses(step: TourStep, ctx: TourContext): boolean {
  if (step.requiresModule && !ctx.moduleEnabled(step.requiresModule)) return false

  if (step.requiresRole) {
    if (ctx.role === null || !step.requiresRole.includes(ctx.role)) return false
  }

  if (step.precondition && ctx.jobHasOpenWork !== null) {
    const wants = step.precondition === 'job-has-open-work'
    if (wants !== ctx.jobHasOpenWork) return false
  }

  return true
}

/** Order-preserving filter over a full, author-order step list. Used both
 * to decide whether a tour is worth starting at all (an empty result means
 * the caller must refuse to start — with a toast, not a silently inert
 * tour) and by the host to render an honest "N of total" progress rail. */
export function visibleSteps(steps: readonly TourStep[], ctx: TourContext): TourStep[] {
  return steps.filter((step) => stepPasses(step, ctx))
}

/** Whole-tour gating (PRP 05, TourDef.requiresModule/requiresRole) —
 * checked BEFORE looking at individual steps, at every entry point that can
 * start or resume a tour (useStartTour, useTourParam, TourHost's
 * sessionStorage-resume effect). A tour with no tour-level requirement
 * always passes here; per-step gating (stepPasses) still applies on top. */
export function tourPasses(def: TourDef, ctx: TourContext): boolean {
  if (def.requiresModule && !ctx.moduleEnabled(def.requiresModule)) return false
  if (def.requiresRole) {
    if (ctx.role === null || !def.requiresRole.includes(ctx.role)) return false
  }
  return true
}
