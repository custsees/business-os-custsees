import type { TourId } from '../types/tour'

const STORAGE_KEY = 'mc_tourProgress'
// Separate key (PRP 04): completion history and the per-user on/off switch
// are different concerns with different lifetimes — Reset progress must not
// silently flip this back on, and turning tours off must not erase what was
// already completed.
const PREFS_KEY = 'mc_tourPrefs'

export interface TourProgressStore {
  completed(): Promise<TourId[]>
  markComplete(id: TourId): Promise<void>
  reset(): Promise<void>
  /** Per-user "show guided tours" toggle. Absent ⇒ true (opt-out, not opt-in). */
  enabled(): Promise<boolean>
  setEnabled(value: boolean): Promise<void>
}

type MinimalStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Factory so the unit tests can inject an in-memory stub instead of the
 * real `localStorage` (this repo's vitest runs in a Node environment, no
 * jsdom — see vitest.config.mts). `localTourProgress` below binds it to the
 * real browser storage lazily (never at module scope, matching every other
 * mc_* storage access in this codebase). */
export function createTourProgressStore(getStorage: () => MinimalStorage): TourProgressStore {
  function read(): TourId[] {
    try {
      const raw = getStorage().getItem(STORAGE_KEY)
      if (!raw) return []
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      const ids = parsed.filter((x): x is TourId => typeof x === 'string')
      return Array.from(new Set(ids))
    } catch {
      // Malformed JSON, or storage inaccessible (Safari private mode) — degrade to empty rather than throw.
      return []
    }
  }

  function write(ids: TourId[]): void {
    try {
      getStorage().setItem(STORAGE_KEY, JSON.stringify(ids))
    } catch {
      /* Safari private mode */
    }
  }

  return {
    completed: async () => read(),
    markComplete: async (id) => {
      const current = read()
      if (!current.includes(id)) write([...current, id])
    },
    reset: async () => {
      try {
        getStorage().removeItem(STORAGE_KEY)
      } catch {
        /* Safari private mode */
      }
    },
    enabled: async () => {
      try {
        const raw = getStorage().getItem(PREFS_KEY)
        return raw !== '0'
      } catch {
        return true
      }
    },
    setEnabled: async (value) => {
      try {
        getStorage().setItem(PREFS_KEY, value ? '1' : '0')
      } catch {
        /* Safari private mode */
      }
    },
  }
}

/** Decision 7: localStorage now, account-backed later as a one-file swap —
 * every call site is already async so that swap changes zero signatures. */
export const localTourProgress: TourProgressStore = createTourProgressStore(() => localStorage)
