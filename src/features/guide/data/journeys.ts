import type { ModuleId } from '@/lib/modules'
import type { UserRole } from '@/types/database'

export type JourneyId =
  | 'automate-a-job'
  | 'talk-to-your-agent'
  | 'connect-an-action'
  | 'hire-a-blueprint'
  | 'read-the-map'
  | 'equip-an-agent'

export interface JourneyDef {
  id: JourneyId
  requiresModule: ModuleId | null
  /** null = every role */
  requiresRole: readonly UserRole[] | null
  /** Filled in by PRP 03/05. Absent = card renders "coming soon", not broken. */
  available: boolean
}

// PRP 05 flips the last two live — all four journeys the epic promised.
export const JOURNEYS: readonly JourneyDef[] = [
  { id: 'automate-a-job', requiresModule: 'autonomy', requiresRole: null, available: true },
  { id: 'talk-to-your-agent', requiresModule: null, requiresRole: null, available: true },
  { id: 'connect-an-action', requiresModule: null, requiresRole: ['owner', 'admin'], available: true },
  { id: 'hire-a-blueprint', requiresModule: 'autonomy', requiresRole: ['owner', 'admin'], available: true },
  { id: 'read-the-map', requiresModule: 'autonomy', requiresRole: null, available: true },
  { id: 'equip-an-agent', requiresModule: null, requiresRole: ['owner', 'admin'], available: true },
]
