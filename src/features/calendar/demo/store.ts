import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { demoStoreKey } from '@/lib/demo-mode'
import { demoEventsForCurrentWeek, type DemoEvent } from './data'
import type { Locale } from '@/i18n/config'

/**
 * The demo calendar's local state (demo-mode epic, PRP 05) — persisted at
 * `demoStoreKey('calendar')`, entirely separate from
 * `useCalendarCommandCenter` (the real calendar's hook), `local-first`'s
 * event queue, and `/api/calendar/*`. Same structural safety guarantee as
 * `features/tasks/demo/store.ts`: every mutation runs through this store's
 * own actions, none of which construct a Supabase client, call
 * `upsertLocalEvent`, or fetch a real calendar route — there is no code
 * path from here to Google or the mirror, not just a guarded one.
 */
const STORAGE_KEY = demoStoreKey('calendar')

export interface DemoEventInput {
  title: string
  description: string | null
  location: string | null
  calendarId: string
  start: string
  end: string
  allDay: boolean
}

interface DemoCalendarStore {
  events: DemoEvent[]
  hasHydrated: boolean
  setHasHydrated: (value: boolean) => void
  hydrateIfEmpty: (locale: Locale) => void
  addEvent: (input: DemoEventInput) => void
  updateEvent: (id: string, patch: Partial<DemoEventInput>) => void
  removeEvent: (id: string) => void
  reset: (locale: Locale) => void
}

export const useDemoCalendarStore = create<DemoCalendarStore>()(
  persist(
    (set) => ({
      events: [],
      hasHydrated: false,
      setHasHydrated: (value) => set({ hasHydrated: value }),
      hydrateIfEmpty: (locale) =>
        set((state) => (state.events.length > 0 ? state : { events: demoEventsForCurrentWeek(locale) })),
      addEvent: (input) =>
        set((state) => ({
          events: [
            ...state.events,
            { id: `demo-user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, attendees: null, ...input },
          ],
        })),
      updateEvent: (id, patch) =>
        set((state) => ({ events: state.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) })),
      removeEvent: (id) => set((state) => ({ events: state.events.filter((e) => e.id !== id) })),
      reset: (locale) => set({ events: demoEventsForCurrentWeek(locale) }),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      partialize: (state) => ({ events: state.events }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    },
  ),
)
