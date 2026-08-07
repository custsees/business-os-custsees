import type { ModuleId } from '@/lib/modules'
import type { UserRole } from '@/types/database'
import type { TourStep } from '../types/tour'

/** Shared by useStartTour (launching fresh) and TourHost (resuming a
 * sessionStorage-persisted tour after reload) so gating can never drift
 * between the two paths. */
export function isStepVisible(
  step: TourStep,
  isModuleEnabled: (moduleId: ModuleId) => boolean,
  role: UserRole,
): boolean {
  if (step.requiresModule && !isModuleEnabled(step.requiresModule)) return false
  if (step.requiresRole && !step.requiresRole.includes(role)) return false
  return true
}
