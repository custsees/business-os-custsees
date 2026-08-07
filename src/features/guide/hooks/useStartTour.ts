'use client'

import { useCallback } from 'react'
import { useModules } from '@/shared/hooks/useModules'
import { useAuth } from '@/hooks/useAuth'
import { getTour } from '../data/tours'
import { useTourStore } from '../stores/tour-store'
import { isStepVisible } from '../lib/step-visibility'
import type { TourId } from '../types/tour'

/** The one way to launch a tour by id — resolves the registry def, filters
 * steps by requiresModule/requiresRole, and hands the already-visible set
 * to the store (its `start` deliberately takes pre-filtered steps so the
 * progress rail never counts a step nobody will see). A tour with zero
 * visible steps after gating does not start at all. */
export function useStartTour() {
  const { isEnabled } = useModules()
  const { role } = useAuth()
  const start = useTourStore((s) => s.start)

  return useCallback(
    (id: TourId) => {
      const def = getTour(id)
      if (!def) return
      const visible = def.steps.filter((step) => isStepVisible(step, isEnabled, role))
      if (visible.length === 0) return
      start(id, visible)
    },
    [isEnabled, role, start],
  )
}
