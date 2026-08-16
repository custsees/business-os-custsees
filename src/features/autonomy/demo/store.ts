import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { demoStoreKey } from '@/lib/demo-mode'
import type { AutonomyJobState, AutonomyLinkedKind, AutonomyStatus } from '../types'
import type { AutonomyMode } from '@/lib/modules'

/**
 * The demo autonomy board's local state (demo-mode epic, PRP 07) —
 * persisted at `demoStoreKey('autonomia')`, entirely separate from
 * `/api/autonomy/state`. Same structural guarantee as every other demo
 * store in this epic: every mutation runs through these actions, none of
 * which fetch a real route.
 *
 * Keyed by MODE, not a flat job-id map — business and family are two
 * disjoint catalogs with their own job ids (the real overlay scopes state
 * per-mode the same way, via `autonomy_job_state.catalog`; see
 * `agent-blueprint-taxonomy` epic's PRP 03/04). Switching mode while demo
 * is on must show that mode's OWN demo progress, not an empty board
 * because the store still only knows the other mode's job ids.
 */
const STORAGE_KEY = demoStoreKey('autonomia')

interface DemoAutonomyStore {
  overlaysByMode: Partial<Record<AutonomyMode, Record<string, AutonomyJobState>>>
  hasHydrated: boolean
  setHasHydrated: (value: boolean) => void
  hydrateIfEmpty: (mode: AutonomyMode, seed: Record<string, AutonomyJobState>) => void
  setStatus: (mode: AutonomyMode, jobId: string, status: AutonomyStatus, selfReported?: boolean) => void
  setNotes: (mode: AutonomyMode, jobId: string, notes: string | null) => void
  setLink: (mode: AutonomyMode, jobId: string, link: { kind: AutonomyLinkedKind; ref: string; label: string }) => void
  clearLink: (mode: AutonomyMode, jobId: string) => void
}

function upsert(
  overlaysByMode: DemoAutonomyStore['overlaysByMode'],
  mode: AutonomyMode,
  jobId: string,
  patch: Partial<AutonomyJobState>,
): DemoAutonomyStore['overlaysByMode'] {
  const bucket = overlaysByMode[mode] ?? {}
  const existing: AutonomyJobState = bucket[jobId] ?? {
    jobId,
    status: 'not_started',
    notes: null,
    linkedKind: null,
    linkedRef: null,
    linkedLabel: null,
    selfReported: false,
    projectId: null,
    updatedBy: null,
    updatedAt: new Date().toISOString(),
  }
  return {
    ...overlaysByMode,
    [mode]: { ...bucket, [jobId]: { ...existing, ...patch, updatedAt: new Date().toISOString() } },
  }
}

export const useDemoAutonomyStore = create<DemoAutonomyStore>()(
  persist(
    (set) => ({
      overlaysByMode: {},
      hasHydrated: false,
      setHasHydrated: (value) => set({ hasHydrated: value }),
      hydrateIfEmpty: (mode, seed) =>
        set((state) =>
          state.overlaysByMode[mode]
            ? state
            : { overlaysByMode: { ...state.overlaysByMode, [mode]: seed } },
        ),
      setStatus: (mode, jobId, status, selfReported) =>
        set((state) => ({ overlaysByMode: upsert(state.overlaysByMode, mode, jobId, { status, ...(selfReported !== undefined ? { selfReported } : {}) }) })),
      setNotes: (mode, jobId, notes) =>
        set((state) => ({ overlaysByMode: upsert(state.overlaysByMode, mode, jobId, { notes }) })),
      setLink: (mode, jobId, link) =>
        set((state) => ({ overlaysByMode: upsert(state.overlaysByMode, mode, jobId, { linkedKind: link.kind, linkedRef: link.ref, linkedLabel: link.label }) })),
      clearLink: (mode, jobId) =>
        set((state) => ({ overlaysByMode: upsert(state.overlaysByMode, mode, jobId, { linkedKind: null, linkedRef: null, linkedLabel: null }) })),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      partialize: (state) => ({ overlaysByMode: state.overlaysByMode }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    },
  ),
)
