'use client'

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { type AutonomyViewId, isAutonomyViewId } from '../types'

/**
 * URL state for /autonomia (mirrors src/features/deck/hooks/useDeckParams.ts):
 * ?view= + ?dept= + ?job= + ?skill=, so the board and the skills catalog are
 * both deep-linkable (epic README, D0 / reference §5.3). ?skill= drives
 * SkillsView's drawer the same way ?job= drives the board's — added so the
 * map's sprouted skill dots (JobNodeMap -> FanView) have something to link
 * to (autonomy-map-hardening PRP 03, F11).
 */
export function useAutonomyParams() {
  const router = useRouter()
  const params = useSearchParams()

  const rawView = params.get('view') ?? 'board'
  const view: AutonomyViewId = isAutonomyViewId(rawView) ? rawView : 'board'
  const dept = params.get('dept')
  const job = params.get('job')
  const skill = params.get('skill')

  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString())
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === '') next.delete(key)
        else next.set(key, value)
      }
      const qs = next.toString()
      router.replace(qs ? `/autonomia?${qs}` : '/autonomia', { scroll: false })
    },
    [router, params],
  )

  const navigate = useCallback(
    (next: AutonomyViewId) => setParams({ view: next === 'board' ? null : next }),
    [setParams],
  )

  return { view, dept, job, skill, params, setParams, navigate }
}
