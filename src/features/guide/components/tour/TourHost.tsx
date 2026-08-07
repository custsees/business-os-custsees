'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useModules } from '@/shared/hooks/useModules'
import { useAuth } from '@/hooks/useAuth'
import { useIsMobile, useMediaQuery } from '@/shared/hooks/useMediaQuery'
import { useTourStore, readPersistedTour } from '../../stores/tour-store'
import { getTour } from '../../data/tours'
import { isStepVisible } from '../../lib/step-visibility'
import { localTourProgress } from '../../lib/tour-progress'
import { useAnchorRect } from '../../hooks/useAnchorRect'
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
  const stepIndex = useTourStore((s) => s.stepIndex)
  const visibleSteps = useTourStore((s) => s.visibleSteps)
  const resume = useTourStore((s) => s.resume)
  const next = useTourStore((s) => s.next)
  const back = useTourStore((s) => s.back)
  const stop = useTourStore((s) => s.stop)

  // Restore a tour paused by a reload. Deliberately a post-mount effect,
  // not read at module scope in the store — see readPersistedTour()'s own
  // comment: the server always renders {activeTour: null}, so restoring
  // here (after hydration) can never mismatch the first client render.
  // Gating is recomputed fresh, since it may have changed while paused.
  useEffect(() => {
    const persisted = readPersistedTour()
    if (!persisted) return
    const def = getTour(persisted.activeTour)
    if (!def) return
    const visible = def.steps.filter((step) => isStepVisible(step, isEnabled, role))
    if (visible.length === 0) return
    resume(persisted.activeTour, persisted.stepIndex, visible)
    // Runs once on mount only — re-filtering on every isEnabled/role change
    // would fight a tour already in progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const step = visibleSteps[stepIndex] ?? null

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
    const onClick = () => next()
    el.addEventListener('click', onClick)
    return () => el.removeEventListener('click', onClick)
  }, [step, next, anchorRect])

  if (!activeTour || !step) return null

  const isLast = stepIndex === visibleSteps.length - 1

  // TourDef.handoff (the agent-handoff CTA on the last step, decision 10)
  // is deliberately not rendered here — no journey has real handoff-draft
  // copy yet (__smoke's is false). PRP 03 wires it in alongside the first
  // real journeys.

  const handleFinish = () => {
    void localTourProgress.markComplete(activeTour)
    stop('completed')
  }
  const handleSkip = () => stop('dismissed')
  const handleNext = isLast ? handleFinish : next

  if (isMobile) {
    return (
      <TourCardStack
        tourId={activeTour}
        step={step}
        stepIndex={stepIndex}
        totalSteps={visibleSteps.length}
        isLast={isLast}
        onNext={handleNext}
        onBack={back}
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
        stepIndex={stepIndex}
        totalSteps={visibleSteps.length}
        isLast={isLast}
        anchorRect={step.anchor ? anchorRect : null}
        reducedMotion={reducedMotion}
        onNext={handleNext}
        onBack={back}
        onSkip={handleSkip}
      />
    </>
  )
}
