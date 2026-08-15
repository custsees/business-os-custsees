import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MissionTask } from '../types'
import { fixtureTasksAsMissionTasks } from '../data'

/**
 * Mission Control's persisted local state (mission-control epic, PRP 02),
 * modeled on `src/features/draw/stores/draw-store.ts` — the one existing
 * `persist` precedent in this app.
 *
 * NOT `mc:*` — `src/shared/stores/tasks-store.ts` already owns
 * `mc:showBacklog` (an older, app-wide use of "mc" unrelated to this page).
 */
const STORAGE_KEY = 'business-os-mission-control'

interface MissionControlStore {
  tasks: MissionTask[]
  /** False until zustand's persist middleware has rehydrated from
   * localStorage (or determined there's nothing to rehydrate). Consumers
   * that render task-derived content should gate on this to avoid a
   * flash of fixture-only data before a user's own changes swap in —
   * see PRP 02 ground truth on KanbanBoard.tsx's identical concern. */
  hasHydrated: boolean
  setHasHydrated: (value: boolean) => void
  setTasks: (tasks: MissionTask[]) => void
}

export const useMissionControlStore = create<MissionControlStore>()(
  persist(
    (set) => ({
      tasks: fixtureTasksAsMissionTasks(),
      hasHydrated: false,
      setHasHydrated: (value) => set({ hasHydrated: value }),
      setTasks: (tasks) => set({ tasks }),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      partialize: (state) => ({ tasks: state.tasks }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    },
  ),
)
