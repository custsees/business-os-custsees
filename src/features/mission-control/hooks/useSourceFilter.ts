'use client'

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import type { FixtureSource } from '../types'

const VALID_SOURCES: readonly FixtureSource[] = ['slack', 'gmail', 'calendar', 'manual']

/** The `?source=` filter, applied to BOTH the task board and the
 * Day-at-a-glance regions (mission-control epic, PRP 03 §3) — one piece of
 * state, read in one place, passed down, so the whole page answers "just
 * my Slack work" coherently rather than each section filtering
 * independently. */
export function useSourceFilter() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const raw = searchParams.get('source')
  const source: FixtureSource | null = VALID_SOURCES.includes(raw as FixtureSource) ? (raw as FixtureSource) : null

  const setSource = useCallback(
    (next: FixtureSource | null) => {
      const params = new URLSearchParams(searchParams.toString())
      if (next) params.set('source', next)
      else params.delete('source')
      const qs = params.toString()
      router.replace(qs ? `/mission-control?${qs}` : '/mission-control', { scroll: false })
    },
    [router, searchParams],
  )

  return { source, setSource }
}
