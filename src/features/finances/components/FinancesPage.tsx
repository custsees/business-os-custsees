'use client'

import { Suspense } from 'react'
import { FinancesShell } from './FinancesShell'
import { useDemoMode } from '@/shared/hooks/useDemoMode'
import { DemoFinanzas } from '../demo/DemoFinanzas'

/**
 * `/finanzas` (PRP 05). The page used to be a 378-line scroll carrying summary
 * cards, charts, movements, closes and accounts at once; it is now rail-
 * navigated, and every one of those sections lives in its own view under
 * `components/views/`.
 *
 * Suspense because the shell reads `?view=` via `useSearchParams`, which Next
 * requires to be suspended in a statically-analyzable boundary.
 *
 * Demo mode (demo-mode epic, PRP 06): branches here, not in `page.tsx` —
 * the server component above this one already owns the real, unrelated
 * `installation_modules` gate (a disabled `finances` module 404s before
 * either tree below ever mounts, regardless of demo state). `DemoFinanzas`
 * never calls `useFinances`/`useFinanceDocuments`, so `/api/finanzas` sees
 * zero requests while demo is on.
 */
export function FinancesPage() {
  const { demo } = useDemoMode()
  if (demo) return <DemoFinanzas />
  return (
    <Suspense fallback={<div className="h-full animate-pulse bg-card/40" />}>
      <FinancesShell />
    </Suspense>
  )
}
