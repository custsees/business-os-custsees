import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { demoStoreKey } from '@/lib/demo-mode'
import { demoTasksAsOfNow, type DemoTask, type DemoTaskStatus } from './data'
import type { Locale } from '@/i18n/config'

/**
 * The demo board's local state (demo-mode epic, PRP 04) — persisted at
 * `demoStoreKey('board')`, entirely separate from `useTasksStore` (the
 * real board's global store) and from `local-first`'s sync queue. This is
 * the structural half of PRP 04's safety guarantee: this store's actions
 * are the ONLY way a demo task can be mutated, and none of them ever
 * construct a Supabase client, call an `/api/tasks` route, or touch
 * `upsertLocalTask` — there is no code path from here to the real
 * database, not just a guarded one.
 *
 * Seeding is locale-aware but deliberately NOT done at module scope
 * (`create()` runs once, long before any component knows the active
 * locale) — `hydrateIfEmpty(locale)` is called from the demo board shell's
 * mount effect instead, mirroring `mission-control-store.ts`'s own
 * hasHydrated pattern for the same class of problem.
 */
const STORAGE_KEY = demoStoreKey('board')

interface DemoBoardStore {
  tasks: DemoTask[]
  hasHydrated: boolean
  setHasHydrated: (value: boolean) => void
  hydrateIfEmpty: (locale: Locale) => void
  addTask: (input: { title: string; description: string; projectId: string | null }) => void
  updateStatus: (id: string, status: DemoTaskStatus) => void
  updateTask: (id: string, patch: Partial<Pick<DemoTask, 'title' | 'description' | 'projectId'>>) => void
  removeTask: (id: string) => void
  reset: (locale: Locale) => void
}

export const useDemoBoardStore = create<DemoBoardStore>()(
  persist(
    (set) => ({
      tasks: [],
      hasHydrated: false,
      setHasHydrated: (value) => set({ hasHydrated: value }),
      hydrateIfEmpty: (locale) =>
        set((state) => (state.tasks.length > 0 ? state : { tasks: demoTasksAsOfNow(locale) })),
      addTask: (input) =>
        set((state) => ({
          tasks: [
            ...state.tasks,
            {
              id: `demo-user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              title: input.title,
              description: input.description,
              status: 'backlog',
              projectId: input.projectId,
              dueAt: null,
            },
          ],
        })),
      updateStatus: (id, status) =>
        set((state) => ({ tasks: state.tasks.map((t) => (t.id === id ? { ...t, status } : t)) })),
      updateTask: (id, patch) =>
        set((state) => ({ tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
      removeTask: (id) => set((state) => ({ tasks: state.tasks.filter((t) => t.id !== id) })),
      reset: (locale) => set({ tasks: demoTasksAsOfNow(locale) }),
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
