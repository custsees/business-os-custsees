import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MissionTask, NewTaskInput, FixtureTaskStatus } from '../types'
import { fixtureTasksAsMissionTasks } from '../data'
import { refreshTasks, resetTasks, buildUserTask } from '../lib/merge'

/**
 * Mission Control's persisted local state (mission-control epic, PRP 02-03),
 * modeled on `src/features/draw/stores/draw-store.ts` — the one existing
 * `persist` precedent in this app.
 *
 * NOT `mc:*` — `src/shared/stores/tasks-store.ts` already owns
 * `mc:showBacklog` (an older, app-wide use of "mc" unrelated to this page).
 *
 * Refresh/Reset/create logic itself lives in `../lib/merge.ts` as pure,
 * independently-tested functions — this store only ever calls them, never
 * reimplements the merge semantics inline.
 *
 * Demo mode (demo-mode epic, PRP 02) gates this store's contents at the
 * SHELL, not here — the store keeps unconditionally seeding/persisting the
 * fixtures exactly as it always has, so an existing user's persisted state
 * is untouched and turning demo mode back on restores it. Each skin's
 * `MissionControlShell` computes `workingTasks` as `hasHydrated && demo ?
 * tasks : []` and simply doesn't render the fixture UI when demo is off.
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
  refresh: () => void
  reset: () => void
  addTask: (input: NewTaskInput) => void
  updateStatus: (id: string, status: FixtureTaskStatus) => void
  /** Records the real board row a task was copied to (PRP 04) — the task
   * stays in Mission Control (a copy, not a move), this just marks it as
   * already sent so it can't be sent twice. */
  setBoardTaskId: (id: string, boardTaskId: string) => void
}

export const useMissionControlStore = create<MissionControlStore>()(
  persist(
    (set) => ({
      tasks: fixtureTasksAsMissionTasks(),
      hasHydrated: false,
      setHasHydrated: (value) => set({ hasHydrated: value }),
      setTasks: (tasks) => set({ tasks }),
      refresh: () => set((state) => ({ tasks: refreshTasks(state.tasks, fixtureTasksAsMissionTasks()) })),
      reset: () => set({ tasks: resetTasks(fixtureTasksAsMissionTasks()) }),
      addTask: (input) => set((state) => ({ tasks: [...state.tasks, buildUserTask(input)] })),
      updateStatus: (id, status) =>
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === id ? { ...t, status } : t)),
        })),
      setBoardTaskId: (id, boardTaskId) =>
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === id ? { ...t, boardTaskId } : t)),
        })),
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
