'use client'

import { useEffect, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { useModules } from '@/shared/hooks/useModules'
import { useAuth } from '@/hooks/useAuth'
import { getTour, isTourId } from '../data/tours'
import { useTourStore } from '../stores/tour-store'
import { tourPasses, visibleSteps, type TourContext } from '../lib/step-gating'

/** `?tour=<id>` deep link (PRP 04) — agent-launchable and shareable.
 * Mounted once in TourHost, same ref-guard + `window.history.replaceState`
 * idiom as board/page.tsx's `?project=` handler and useAskAgent's `?draft=`.
 *
 * Deliberately bypasses the per-user "show guided tours" toggle — decision:
 * off means "stop interrupting me," not "never again"; an explicit link
 * someone followed on purpose is an explicit request. */
export function useTourParam(): void {
  const searchParams = useSearchParams()
  const { isEnabled } = useModules()
  const { role } = useAuth()
  const jobHasOpenWork = useTourStore((s) => s.jobHasOpenWork)
  const start = useTourStore((s) => s.start)
  const consumed = useRef(false)

  useEffect(() => {
    if (consumed.current) return
    const raw = searchParams.get('tour')
    if (!raw) return
    consumed.current = true

    // Strip regardless of outcome — a stale/invalid/ineligible link must
    // not keep re-triggering on every re-render, and a refresh shouldn't
    // re-apply it. router.replace would re-navigate; history.replaceState
    // doesn't, so no scroll reset and no extra render.
    const url = new URL(window.location.href)
    url.searchParams.delete('tour')
    window.history.replaceState({}, '', `${url.pathname}${url.search}`)

    // Unknown id: ignore silently — do not toast at someone who followed a stale link.
    if (!isTourId(raw)) return
    const def = getTour(raw)
    if (!def) return

    const ctx: TourContext = { moduleEnabled: isEnabled, role, jobHasOpenWork }
    // Ineligible (module off / wrong role, whole-tour or per-step): the
    // link degrades to the plain page, never a broken overlay. Checking
    // tourPasses here matters beyond consistency — a tour like
    // hire-a-blueprint has no journey card to hide behind on this path, so
    // whole-tour gating is the only thing stopping a member from starting
    // it via a bare `?tour=` link.
    if (!tourPasses(def, ctx) || visibleSteps(def.steps, ctx).length === 0) return

    start(raw, def.steps, ctx)
  }, [searchParams, isEnabled, role, jobHasOpenWork, start])
}
