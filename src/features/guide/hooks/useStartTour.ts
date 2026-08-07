'use client'

import { useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { useModules } from '@/shared/hooks/useModules'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/shared/components/toast'
import { getTour } from '../data/tours'
import { useTourStore } from '../stores/tour-store'
import { tourPasses, visibleSteps } from '../lib/step-gating'
import type { TourId } from '../types/tour'

/** The one way to launch a tour by id — resolves the registry def and
 * checks whether ANY of its steps survive live gating before starting.
 * Zero visible steps is surfaced with a toast (PRP 03 — "let the caller
 * refuse to start, with a toast, rather than opening a zero-step tour"),
 * not a silent no-op: a user who explicitly clicked "start this tour"
 * deserves to know why nothing happened. */
export function useStartTour() {
  const t = useTranslations('guide')
  const toast = useToast()
  const { isEnabled } = useModules()
  const { role } = useAuth()
  const jobHasOpenWork = useTourStore((s) => s.jobHasOpenWork)
  const start = useTourStore((s) => s.start)

  return useCallback(
    (id: TourId) => {
      const def = getTour(id)
      if (!def) return
      const ctx = { moduleEnabled: isEnabled, role, jobHasOpenWork }
      if (!tourPasses(def, ctx) || visibleSteps(def.steps, ctx).length === 0) {
        toast.error(t('tour.unavailable'))
        return
      }
      start(id, def.steps, ctx)
    },
    [isEnabled, role, jobHasOpenWork, start, toast, t],
  )
}
