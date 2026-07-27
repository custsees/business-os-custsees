'use client'

import { Suspense } from 'react'
import { FinancesShell } from './FinancesShell'

/**
 * `/finanzas` (PRP 05). The page used to be a 378-line scroll carrying summary
 * cards, charts, movements, closes and accounts at once; it is now rail-
 * navigated, and every one of those sections lives in its own view under
 * `components/views/`.
 *
 * Suspense because the shell reads `?view=` via `useSearchParams`, which Next
 * requires to be suspended in a statically-analyzable boundary.
 */
export function FinancesPage() {
  return (
    <Suspense fallback={<div className="h-full animate-pulse bg-card/40" />}>
      <FinancesShell />
    </Suspense>
  )
}
