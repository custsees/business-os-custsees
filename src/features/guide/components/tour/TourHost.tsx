'use client'

import { useEffect, useMemo } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useModules } from '@/shared/hooks/useModules'
import { useAuth } from '@/hooks/useAuth'
import { useIsMobile, useMediaQuery } from '@/shared/hooks/useMediaQuery'
import { useTourStore, readPersistedTour } from '../../stores/tour-store'
import { getTour } from '../../data/tours'
import { visibleSteps, type TourContext } from '../../lib/step-gating'
import { localTourProgress } from '../../lib/tour-progress'
import { useAnchorRect } from '../../hooks/useAnchorRect'
import { useTourParam } from '../../hooks/useTourParam'
import { Spotlight } from './Spotlight'
import { CoachMark } from './CoachMark'
import { TourCardStack } from './TourCardStack'

/** Single mount in dashboard-shell.tsx, alongside <SearchDialog/> and
 * <KeyboardShortcutsHelp/>. Renders nothing for the overwhelming majority
 * of page loads (nobody has an active tour) — cheap no-op despite being in
 * the tree on every route. */
export function TourHost() {
  const pathname = usePathname()
  const router = useRouter()
  const isMobile = useIsMobile()
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const { isEnabled } = useModules()
  const { role } = useAuth()

  const activeTour = useTourStore((s) => s.activeTour)
  const rawSteps = useTourStore((s) => s.rawSteps)
  const stepIndex = useTourStore((s) => s.stepIndex)
  const jobHasOpenWork = useTourStore((s) => s.jobHasOpenWork)
  const resume = useTourStore((s) => s.resume)
  const storeNext = useTourStore((s) => s.next)
  const storeBack = useTourStore((s) => s.back)
  const stop = useTourStore((s) => s.stop)

  // Live gating context — precondition (e.g. job-has-open-work) is only
  // knowable once BoardView mounts and reports it, which happens mid-tour,
  // so this MUST be recomputed every render rather than frozen at launch.
  const ctx = useMemo<TourContext>(
    () => ({ moduleEnabled: isEnabled, role, jobHasOpenWork }),
    [isEnabled, role, jobHasOpenWork],
  )

  // Restore a tour paused by a reload. Deliberately a post-mount effect,
  // not read at module scope in the store — see readPersistedTour()'s own
  // comment: the server always renders {activeTour: null}, so restoring
  // here (after hydration) can never mismatch the first client render.
  useEffect(() => {
    const persisted = readPersistedTour()
    if (!persisted) return
    const def = getTour(persisted.activeTour)
    if (!def) return
    resume(persisted.activeTour, persisted.stepIndex, def.steps)
    // Runs once on mount only — re-filtering on every isEnabled/role change
    // would fight a tour already in progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Declared AFTER the resume effect above: React runs effects in
  // declaration order, so an explicit `?tour=` link always wins over
  // whatever a paused sessionStorage tour would have restored — the
  // explicit request is the one that should survive.
  useTourParam()

  const shown = useMemo(() => visibleSteps(rawSteps, ctx), [rawSteps, ctx])
  const step = rawSteps[stepIndex] ?? null
  const shownIndex = step ? shown.findIndex((s) => s.id === step.id) : -1

  // Safety net: if live context changed enough that the CURRENT step no
  // longer passes (e.g. jobHasOpenWork just flipped under the user), skip
  // forward to the next one that does, same as a real next() press. A tour
  // must never sit on a step that's lying about the app's actual state —
  // and if literally nothing passes anymore, close rather than render
  // nothing with no way to dismiss it.
  useEffect(() => {
    if (!activeTour || !step || shownIndex !== -1) return
    if (shown.length === 0) stop('dismissed')
    else storeNext(ctx)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTour, step, shownIndex])

  // Navigate to the step's own route before measuring its anchor.
  useEffect(() => {
    if (!step?.route || pathname === step.route) return
    router.push(step.route)
  }, [step, pathname, router])

  const anchorRect = useAnchorRect(step?.anchor ?? null, reducedMotion)

  // Hybrid advance (decision 4): clicking the real anchored element also
  // advances the tour. Never preventDefault — the click's real action must
  // still happen; re-attaches once anchorRect confirms the element exists
  // (it may not yet, right after a route change).
  useEffect(() => {
    if (!step || step.advanceOn !== 'click' || !step.anchor) return
    const el = document.querySelector<HTMLElement>(`[data-tour="${step.anchor}"]`)
    if (!el) return
    const onClick = () => storeNext(ctx)
    el.addEventListener('click', onClick)
    return () => el.removeEventListener('click', onClick)
  }, [step, storeNext, ctx, anchorRect])

  if (!activeTour || !step || shownIndex === -1) return null

  const isLast = shownIndex === shown.length - 1

  const handleFinish = () => {
    void localTourProgress.markComplete(activeTour)
    stop('completed')
  }
  const handleSkip = () => stop('dismissed')
  const handleNext = isLast ? handleFinish : () => storeNext(ctx)
  const handleBack = () => storeBack(ctx)

  if (isMobile) {
    return (
      <TourCardStack
        tourId={activeTour}
        step={step}
        stepIndex={shownIndex}
        totalSteps={shown.length}
        isLast={isLast}
        onNext={handleNext}
        onBack={handleBack}
        onSkip={handleSkip}
      />
    )
  }

  return (
    <>
      <Spotlight rect={step.anchor ? anchorRect : null} reducedMotion={reducedMotion} />
      <CoachMark
        tourId={activeTour}
        step={step}
        stepIndex={shownIndex}
        totalSteps={shown.length}
        isLast={isLast}
        anchorRect={step.anchor ? anchorRect : null}
        reducedMotion={reducedMotion}
        onNext={handleNext}
        onBack={handleBack}
        onSkip={handleSkip}
      />
    </>
  )
}
