'use client'

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { type AutonomyViewId, isAutonomyViewId } from '../types'

/**
 * URL state for /autonomia (mirrors src/features/deck/hooks/useDeckParams.ts):
 * ?view= + ?dept= + ?job=, so the board is deep-linkable (epic README, D0 /
 * reference §5.3) — dept/job do nothing until PRP 05 lands, but the contract
 * exists from the first commit so PRP 05 doesn't have to touch this hook.
 */
export function useAutonomyParams() {
  const router = useRouter()
  const params = useSearchParams()

  const rawView = params.get('view') ?? 'board'
  const view: AutonomyViewId = isAutonomyViewId(rawView) ? rawView : 'board'
  const dept = params.get('dept')
  const job = params.get('job')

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

  return { view, dept, job, params, setParams, navigate }
}
