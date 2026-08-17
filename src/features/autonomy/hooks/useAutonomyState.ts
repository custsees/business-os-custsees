'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocale } from 'next-intl'
import { useAuth } from '@/hooks/useAuth'
import { useCatalog } from '../data/CatalogProvider'
import { computeProgress } from '../lib/progress'
import type { AutonomyJobState, AutonomyStatus } from '../types'
import { linkOnlyPatch } from '../lib/link-payload'
import { useDemoMode } from '@/shared/hooks/useDemoMode'
import { useDemoAutonomyStore } from '../demo/store'
import { demoAutonomyOverlay } from '../demo/data'

/** 'tool'/'api' added by agent-blueprint-taxonomy PRP 04 — see the same type
 * in ../types/index.ts for the full rationale (this is a pre-existing
 * duplicate declaration, not consolidated here — out of this PRP's scope). */
export type AutonomyLinkedKind = 'skill' | 'agent' | 'cron' | 'tool' | 'api'

interface UseAutonomyStateResult {
  stateByJobId: Map<string, AutonomyJobState>
  progress: ReturnType<typeof computeProgress> | null
  loading: boolean
  error: string | null
  /** Cosmetic only — the API is the real gate (owner/admin). */
  canEdit: boolean
  setStatus: (jobId: string, status: AutonomyStatus, opts?: { selfReported?: boolean }) => Promise<AutonomyJobState>
  setNotes: (jobId: string, notes: string | null) => Promise<AutonomyJobState>
  setLink: (jobId: string, link: { kind: AutonomyLinkedKind; ref: string; label: string }) => Promise<AutonomyJobState>
  clearLink: (jobId: string) => Promise<AutonomyJobState>
  /** autonomy-build-job-handoff PRP 02 — one PATCH that raises status (or
   * leaves it alone) and find-or-creates the job's project server-side. */
  build: (jobId: string, opts: { status?: AutonomyStatus }) => Promise<AutonomyJobState>
  refresh: () => Promise<void>
}

function emptyJobState(jobId: string): AutonomyJobState {
  return {
    jobId, status: 'not_started', notes: null, linkedKind: null, linkedRef: null,
    linkedLabel: null, selfReported: false, projectId: null, updatedBy: null,
    updatedAt: new Date().toISOString(),
  }
}

/** Per-installation, shared overlay state (PRP 04) — one board, one truth,
 * not per-browser localStorage like the reference implementation.
 *
 * Demo mode (demo-mode epic, PRP 07): reads/writes go through
 * `useDemoAutonomyStore` instead of `/api/autonomy/state` — the job
 * catalog itself stays real (it's product content, not installation
 * data), only the per-job status/notes/link overlay is swapped. Scoped by
 * `catalog.mode` so switching business/family while demo is on shows that
 * mode's own demo progress, not an empty board.
 */
export function useAutonomyState(): UseAutonomyStateResult {
  const locale = useLocale() === 'en' ? 'en' : 'es'
  const catalog = useCatalog()
  const { role } = useAuth()
  const { demo, resolved: demoResolved } = useDemoMode()
  const [stateByJobId, setStateByJobId] = useState<Map<string, AutonomyJobState>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Generación de la petición vigente — ver el guard equivalente en
  // `useDeckOverview`. El overlay de demo y las filas reales comparten el
  // MISMO `stateByJobId`, así que una respuesta rezagada del fetch real
  // sobrescribe el overlay de demo que ya está en pantalla.
  const requestId = useRef(0)

  const canEdit = role === 'owner' || role === 'admin'

  const demoHasHydrated = useDemoAutonomyStore((s) => s.hasHydrated)
  const demoOverlay = useDemoAutonomyStore((s) => s.overlaysByMode[catalog.mode])
  const demoHydrateIfEmpty = useDemoAutonomyStore((s) => s.hydrateIfEmpty)
  const demoSetStatus = useDemoAutonomyStore((s) => s.setStatus)
  const demoSetNotes = useDemoAutonomyStore((s) => s.setNotes)
  const demoSetLink = useDemoAutonomyStore((s) => s.setLink)
  const demoClearLink = useDemoAutonomyStore((s) => s.clearLink)

  const refresh = useCallback(async () => {
    const id = ++requestId.current
    if (demo) {
      setLoading(false)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/autonomy/state')
      if (!res.ok) throw new Error(`Failed to load autonomy state (${res.status})`)
      const body = await res.json() as { state: AutonomyJobState[] }
      if (id !== requestId.current) return
      setStateByJobId(new Map(body.state.map((s) => [s.jobId, s])))
    } catch (err) {
      if (id !== requestId.current) return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [demo])

  // `refresh` itself never references `catalog` (the fetch is scoped
  // server-side, PRP 05) so its own identity is stable — but the EFFECT
  // still needs `catalog` in its deps: without it, a mode flip that
  // re-renders this component in place (rather than remounting it) would
  // leave `stateByJobId` holding the previous catalog's rows. Exactly the
  // "useMemo missing catalog" trap PRP 05 flagged, just on a useEffect.
  // `demoResolved` por la misma razón que en `useDeckOverview`: sin él, el
  // primer render dispara el fetch real con el `demo: false` inicial y su
  // respuesta aterriza sobre el overlay de demo un segundo después.
  useEffect(() => {
    if (!demoResolved) return
    void refresh()
  }, [refresh, catalog, demoResolved])

  // Seeds this mode's demo overlay once (per mode), the first time demo
  // mode is on and the persisted store has resolved. `hydrateIfEmpty` is
  // itself idempotent, so a re-render doesn't reseed over a user's edits.
  useEffect(() => {
    if (!demo || !demoHasHydrated || demoOverlay) return
    demoHydrateIfEmpty(catalog.mode, demoAutonomyOverlay(catalog, locale))
  }, [demo, demoHasHydrated, demoOverlay, catalog, locale, demoHydrateIfEmpty])

  useEffect(() => {
    if (!demo) return
    setLoading(!demoHasHydrated)
    setStateByJobId(new Map(Object.entries(demoOverlay ?? {})))
  }, [demo, demoHasHydrated, demoOverlay])

  const patch = useCallback(async (jobId: string, body: Record<string, unknown>): Promise<AutonomyJobState> => {
    const res = await fetch('/api/autonomy/state', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId, ...body }),
    })
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}))
      throw new Error(payload.error ?? `Failed to update job (${res.status})`)
    }
    const { state } = await res.json() as { state: AutonomyJobState }
    setStateByJobId((prev) => {
      const next = new Map(prev)
      next.set(jobId, state)
      return next
    })
    return state
  }, [])

  const setStatus = useCallback(
    async (jobId: string, status: AutonomyStatus, opts?: { selfReported?: boolean }) => {
      if (demo) {
        demoSetStatus(catalog.mode, jobId, status, opts?.selfReported)
        return { ...emptyJobState(jobId), status }
      }
      return patch(jobId, { status, ...(opts?.selfReported !== undefined ? { selfReported: opts.selfReported } : {}) })
    },
    [demo, demoSetStatus, catalog.mode, patch],
  )

  const setNotes = useCallback(
    async (jobId: string, notes: string | null) => {
      if (demo) {
        demoSetNotes(catalog.mode, jobId, notes)
        return { ...emptyJobState(jobId), notes }
      }
      return patch(jobId, { notes })
    },
    [demo, demoSetNotes, catalog.mode, patch],
  )

  const setLink = useCallback(
    async (jobId: string, link: { kind: AutonomyLinkedKind; ref: string; label: string }) => {
      if (demo) {
        demoSetLink(catalog.mode, jobId, link)
        return { ...emptyJobState(jobId), linkedKind: link.kind, linkedRef: link.ref, linkedLabel: link.label }
      }
      return patch(jobId, linkOnlyPatch(link))
    },
    [demo, demoSetLink, catalog.mode, patch],
  )

  const clearLink = useCallback(
    async (jobId: string) => {
      if (demo) {
        demoClearLink(catalog.mode, jobId)
        return emptyJobState(jobId)
      }
      return patch(jobId, { unlink: true })
    },
    [demo, demoClearLink, catalog.mode, patch],
  )

  const build = useCallback(
    async (jobId: string, opts: { status?: AutonomyStatus }) => {
      // Demo mode never creates a real project (`ensureProject` is a
      // real-side-effect API feature) — behaves like `setStatus`.
      if (demo) {
        const status = opts.status ?? 'in_development'
        demoSetStatus(catalog.mode, jobId, status)
        return { ...emptyJobState(jobId), status }
      }
      return patch(jobId, {
        ...(opts.status ? { status: opts.status } : {}),
        ensureProject: true,
        locale,
      })
    },
    [demo, demoSetStatus, catalog.mode, patch, locale],
  )

  const progress = useMemo(
    () => (loading ? null : computeProgress(catalog, locale, stateByJobId)),
    [loading, catalog, locale, stateByJobId],
  )

  return { stateByJobId, progress, loading, error, canEdit, setStatus, setNotes, setLink, clearLink, build, refresh }
}
