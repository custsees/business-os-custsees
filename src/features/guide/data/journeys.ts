import type { ModuleId } from '@/lib/modules'
import type { UserRole } from '@/types/database'

export type JourneyId =
  | 'automate-a-job'
  | 'talk-to-your-agent'
  | 'hire-a-blueprint'
  | 'read-the-map'

export interface JourneyDef {
  id: JourneyId
  requiresModule: ModuleId | null
  /** null = every role */
  requiresRole: readonly UserRole[] | null
  /** Filled in by PRP 03/05. Absent = card renders "coming soon", not broken. */
  available: boolean
}

// PRP 03 flips automate-a-job and talk-to-your-agent live; hire-a-blueprint
// and read-the-map stay `available: false` until PRP 05.
export const JOURNEYS: readonly JourneyDef[] = [
  { id: 'automate-a-job', requiresModule: 'autonomy', requiresRole: null, available: true },
  { id: 'talk-to-your-agent', requiresModule: null, requiresRole: null, available: true },
  { id: 'hire-a-blueprint', requiresModule: 'autonomy', requiresRole: ['owner', 'admin'], available: false },
  { id: 'read-the-map', requiresModule: 'autonomy', requiresRole: null, available: false },
]
