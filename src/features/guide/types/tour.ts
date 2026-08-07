import type { ModuleId } from '@/lib/modules'
import type { UserRole } from '@/types/database'

export type TourId =
  | 'automate-a-job'
  | 'talk-to-your-agent'
  | 'hire-a-blueprint'
  | 'read-the-map'
  // Throwaway scaffolding (guided-tour epic, PRP 02) so the engine is
  // verifiable standalone before any real journey exists. PRP 05 deletes
  // this id, its registry entry, and its i18n keys.
  | '__smoke'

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
}
