import type { ModuleId } from '@/lib/modules'
import type { UserRole } from '@/types/database'

export type TourId =
  | 'automate-a-job'
  | 'talk-to-your-agent'
  | 'connect-an-action'
  | 'hire-a-blueprint'
  | 'read-the-map'
  | 'equip-an-agent'

export interface TourStep {
  /** Stable id; also the i18n key suffix (`guide.tours.<tourId>.steps.<id>.*`). Unique within a tour. */
  id: string
  /** The `data-tour` value this step spotlights. null = centered card, no anchor. */
  anchor: string | null
  /** Where the coach mark prefers to sit. The engine flips it if it won't fit. */
  placement: 'top' | 'bottom' | 'left' | 'right' | 'center'
  /** Route this step needs. The engine navigates before showing the step. */
  route?: string
  /** Advance when the anchored element fires this. Hybrid mode (decision 4) — the engine never calls preventDefault, the click still does its real thing. */
  advanceOn?: 'click' | 'none'
  requiresModule?: ModuleId
  requiresRole?: UserRole[]
  /**
   * Runtime condition beyond module/role, evaluated live (not just once at
   * launch) against TourContext — see step-gating.ts. A step whose
   * precondition is false is skipped while navigating, not shown broken.
   */
  precondition?: PreconditionId
}

/** `job-has-open-work` / `job-has-no-open-work`: whether the tour's spotlit
 * job already has a project with open tasks — the fork PRP 03 introduces so
 * "Build this job" (BuildJobButton.tsx) never lies about which shape the
 * button currently renders. */
export type PreconditionId = 'job-has-no-open-work' | 'job-has-open-work'

export interface TourDef {
  id: TourId
  steps: TourStep[]
  /** Final-step agent handoff (decision 10). The draft copy is i18n'd, not here. */
  handoff: boolean
  /**
   * Whole-tour gating (PRP 05) — for a tour where EVERY step needs the same
   * module/role, this is simpler and safer than repeating it on each step,
   * and it is the only thing standing between a member and starting
   * hire-a-blueprint via a bare `?tour=` link: that path has no journey
   * card to hide behind (JourneyDef's own requiresRole only gates the
   * /guide hub card), so per-step gating that happened to leave one step
   * ungated would have been a real bypass, not just an inconsistency.
   */
  requiresModule?: ModuleId
  requiresRole?: UserRole[]
}
