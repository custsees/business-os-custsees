'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocale } from 'next-intl'
import { useAuth } from '@/hooks/useAuth'
import { useCatalog } from '../data/CatalogProvider'
import { computeProgress } from '../lib/progress'
import type { AutonomyJobState, AutonomyStatus } from '../types'
import { linkOnlyPatch } from '../lib/link-payload'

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

/** Per-installation, shared overlay state (PRP 04) — one board, one truth,
 * not per-browser localStorage like the reference implementation. */
export function useAutonomyState(): UseAutonomyStateResult {
  const locale = useLocale() === 'en' ? 'en' : 'es'
  const catalog = useCatalog()
  const { role } = useAuth()
  const [stateByJobId, setStateByJobId] = useState<Map<string, AutonomyJobState>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const canEdit = role === 'owner' || role === 'admin'

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/autonomy/state')
      if (!res.ok) throw new Error(`Failed to load autonomy state (${res.status})`)
      const body = await res.json() as { state: AutonomyJobState[] }
      setStateByJobId(new Map(body.state.map((s) => [s.jobId, s])))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [])

  // `refresh` itself never references `catalog` (the fetch is scoped
  // server-side, PRP 05) so its own identity is stable — but the EFFECT
  // still needs `catalog` in its deps: without it, a mode flip that
  // re-renders this component in place (rather than remounting it) would
  // leave `stateByJobId` holding the previous catalog's rows. Exactly the
  // "useMemo missing catalog" trap PRP 05 flagged, just on a useEffect.
  useEffect(() => {
    void refresh()
  }, [refresh, catalog])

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
    (jobId: string, status: AutonomyStatus, opts?: { selfReported?: boolean }) =>
      patch(jobId, { status, ...(opts?.selfReported !== undefined ? { selfReported: opts.selfReported } : {}) }),
    [patch],
  )

  const setNotes = useCallback((jobId: string, notes: string | null) => patch(jobId, { notes }), [patch])

  const setLink = useCallback(
    (jobId: string, link: { kind: AutonomyLinkedKind; ref: string; label: string }) => patch(jobId, linkOnlyPatch(link)),
    [patch],
  )
  const clearLink = useCallback((jobId: string) => patch(jobId, { unlink: true }), [patch])

  const build = useCallback(
    (jobId: string, opts: { status?: AutonomyStatus }) =>
      patch(jobId, {
        ...(opts.status ? { status: opts.status } : {}),
        ensureProject: true,
        locale,
      }),
    [patch, locale],
  )

  const progress = useMemo(
    () => (loading ? null : computeProgress(catalog, locale, stateByJobId)),
    [loading, catalog, locale, stateByJobId],
  )

  return { stateByJobId, progress, loading, error, canEdit, setStatus, setNotes, setLink, clearLink, build, refresh }
}
